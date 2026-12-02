-- Ra Sign V1 : demandes de signature d'un PDF, lien public de signature,
-- preuve (nom, dessin, date, IP, navigateur, empreinte du PDF), passerelle
-- vers le tableau de bord Ra Pilot.
--
-- Règles (les mêmes que @ra/sign-core) :
-- - une demande part dès sa création (statut « sent ») avec un lien ;
-- - elle expire après sa date limite ; signée ou refusée, elle est figée ;
-- - le PDF est rangé dans le bucket privé sign-documents, un dossier par compte ;
--   la personne qui signe le lit par un lien de lecture temporaire créé par le
--   propriétaire, rendu seulement à qui a le lien de signature.
-- Les tables ne s'écrivent que par les fonctions ci-dessous.

-- ── 1. Stockage des PDF ──────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sign-documents', 'sign-documents', false, 10485760, array['application/pdf']);

create policy "sign-documents: lecture par le propriétaire" on storage.objects
for select to authenticated
using (bucket_id = 'sign-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "sign-documents: dépôt dans son dossier" on storage.objects
for insert to authenticated
with check (bucket_id = 'sign-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── 2. Tables ────────────────────────────────────────────────────────────
create table sign.requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  message text not null default '' check (char_length(message) <= 2000),
  sender_name text not null check (char_length(btrim(sender_name)) between 1 and 200),
  signer_name text not null check (char_length(btrim(signer_name)) between 1 and 200),
  signer_email text not null default '' check (char_length(signer_email) <= 200),
  file_path text not null unique check (char_length(file_path) <= 500),
  file_name text not null check (char_length(file_name) between 1 and 255),
  file_size integer not null check (file_size between 1 and 10485760),
  -- SHA-256 calculé par le navigateur de l'expéditeur ; eTag calculé par le stockage.
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  storage_etag text not null default '' check (char_length(storage_etag) <= 200),
  file_url text not null check (char_length(file_url) <= 4000),
  status text not null default 'sent' check (status in ('sent', 'signed', 'declined', 'canceled')),
  sent_at timestamptz not null default now(),
  expires_on date not null,
  signed_at timestamptz,
  signed_name text check (signed_name is null or char_length(signed_name) <= 200),
  signature_path text check (signature_path is null or char_length(signature_path) <= 50000),
  signer_ip text check (signer_ip is null or char_length(signer_ip) <= 100),
  signer_agent text check (signer_agent is null or char_length(signer_agent) <= 500),
  declined_at timestamptz,
  decline_reason text check (decline_reason is null or char_length(decline_reason) <= 1000),
  canceled_at timestamptz,
  created_at timestamptz not null default now()
);
create index requests_user on sign.requests (user_id, sent_at desc);

create table sign.request_links (
  request_id uuid primary key references sign.requests (id) on delete cascade,
  token_hash bytea not null unique,
  created_at timestamptz not null default now()
);

-- Un PDF lié à une demande ne se supprime pas (ni ne se remplace) : le document
-- lu par la personne qui signe reste celui dont l'empreinte est enregistrée.
-- Après sign.delete_request, il n'est plus lié et l'app peut le retirer.
create policy "sign-documents: suppression par le propriétaire" on storage.objects
for delete to authenticated
using (bucket_id = 'sign-documents'
       and (storage.foldername(name))[1] = (select auth.uid())::text
       and not exists (select 1 from sign.requests r where r.file_path = name));

-- Garde du stockage : tant qu'une demande utilise un PDF, ni suppression ni
-- remplacement, quel que soit le chemin (API de stockage ou SQL). Le verrou par
-- fichier, pris aussi par create_request, empêche les deux de se croiser ; la
-- vérification qui suit le verrou voit les demandes validées entre-temps.
-- Les mises à jour sans effet sur le contenu (date d'accès…) restent permises.
create function sign.guard_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.bucket_id <> 'sign-documents' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'UPDATE' and new.bucket_id = old.bucket_id and new.name = old.name
     and new.version is not distinct from old.version
     and new.metadata is not distinct from old.metadata then
    return new;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('sign-documents/' || old.name, 0));
  if exists (select 1 from sign.requests r where r.file_path = old.name) then
    raise exception 'file_in_use';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger sign_guard_document
before delete or update on storage.objects
for each row execute function sign.guard_document();

-- Lecture seule pour les clients de l'API, chacun ses demandes.
revoke insert, update, delete, truncate on all tables in schema sign from anon, authenticated;
revoke all on sign.request_links from anon, authenticated;
revoke select on all tables in schema sign from anon;

create policy requests_own on sign.requests for select to authenticated
  using (user_id = (select auth.uid()));

-- ── 3. Aides internes ────────────────────────────────────────────────────
-- La demande de la personne connectée, verrouillée ; sinon « not_found ».
create function sign.my_request(p_request uuid)
returns sign.requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  v sign.requests;
begin
  if (select auth.uid()) is null then raise exception 'forbidden'; end if;
  select * into v from sign.requests r
   where r.id = p_request and r.user_id = (select auth.uid())
   for update;
  if not found then raise exception 'not_found'; end if;
  return v;
end;
$$;

-- Chemin d'un PDF : « <id du compte>/<nom>.pdf », sans caractère qui ait un sens
-- dans une adresse web (ni « ? », ni « & », ni « % », ni « / » en plus).
create function sign.valid_file_path(p_path text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_path, '') ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,100}\.pdf$'
$$;

-- Lien de lecture du PDF : exactement l'adresse de lecture signée de CE fichier,
-- sur le stockage de CE projet, suivie seulement de son jeton. Un autre hôte ou
-- un autre fichier ferait lire à la personne un document autre que celui dont
-- l'empreinte est enregistrée.
create function sign.valid_file_url(p_url text, p_path text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  with expected as (
    select 'https://ekhcgjbleslgkwxkplxu.supabase.co/storage/v1/object/sign/sign-documents/'
           || coalesce(p_path, '') || '?token=' as prefix
  )
  select sign.valid_file_path(p_path)
         and starts_with(coalesce(p_url, ''), prefix)
         and substr(p_url, char_length(prefix) + 1) ~ '^[A-Za-z0-9._-]+$'
    from expected
$$;

create function sign.new_link(p_request uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
begin
  insert into sign.request_links (request_id, token_hash)
  values (p_request, pg_catalog.sha256(convert_to(v_token, 'UTF8')))
  on conflict (request_id) do update set token_hash = excluded.token_hash, created_at = now();
  return v_token;
end;
$$;

-- La demande d'un lien de signature (sans verrou), ou une ligne vide.
create function sign.request_by_token(p_token text)
returns sign.requests
language sql
stable
security definer
set search_path = ''
as $$
  select r.* from sign.request_links l join sign.requests r on r.id = l.request_id
   where l.token_hash = pg_catalog.sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
$$;

-- ── 4. Demandes (propriétaire) ───────────────────────────────────────────
create function sign.create_request(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_path text := coalesce(p ->> 'file_path', '');
  v_url text := coalesce(p ->> 'file_url', '');
  v_expires date;
  v_meta jsonb;
  v_size bigint;
  v_id uuid;
begin
  if v_user is null then raise exception 'forbidden'; end if;
  -- Le PDF doit être déjà déposé, dans le dossier de la personne connectée.
  -- Verrou par fichier (le même que sign.guard_document) : une suppression
  -- lancée en même temps attend la fin de la création, puis voit la demande.
  if not sign.valid_file_path(v_path) then raise exception 'file_not_found'; end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('sign-documents/' || v_path, 0));
  select o.metadata into v_meta from storage.objects o
   where o.bucket_id = 'sign-documents' and o.name = v_path
   for share;
  if split_part(v_path, '/', 1) <> v_user::text or not found then
    raise exception 'file_not_found';
  end if;
  -- Taille et type tels que le stockage les a reçus.
  begin
    v_size := (v_meta ->> 'size')::bigint;
  exception when others then
    v_size := null;
  end;
  if v_size is null or v_size <> (p ->> 'file_size')::bigint
     or coalesce(v_meta ->> 'mimetype', '') <> 'application/pdf' then
    raise exception 'invalid_request';
  end if;
  begin
    v_expires := (p ->> 'expires_on')::date;
  exception when others then
    raise exception 'invalid_request';
  end;
  if v_expires is null or v_expires < current_date or v_expires > current_date + 365
     or not sign.valid_file_url(v_url, v_path) then
    raise exception 'invalid_request';
  end if;
  begin
    insert into sign.requests (user_id, title, message, sender_name, signer_name, signer_email,
                               file_path, file_name, file_size, file_sha256, storage_etag,
                               file_url, expires_on)
    values (v_user, btrim(coalesce(p ->> 'title', '')), coalesce(p ->> 'message', ''),
            btrim(coalesce(p ->> 'sender_name', '')), btrim(coalesce(p ->> 'signer_name', '')),
            btrim(coalesce(p ->> 'signer_email', '')), v_path, coalesce(p ->> 'file_name', ''),
            v_size, lower(coalesce(p ->> 'file_sha256', '')),
            left(btrim(coalesce(v_meta ->> 'eTag', ''), '"'), 200), v_url, v_expires)
    returning id into v_id;
  exception when check_violation or not_null_violation or invalid_text_representation
                 or numeric_value_out_of_range or unique_violation then
    raise exception 'invalid_request';
  end;
  return jsonb_build_object('id', v_id, 'token', sign.new_link(v_id));
end;
$$;

-- Nouveau lien (l'ancien ne marche plus), nouvelle date limite et nouveau lien
-- de lecture du PDF. Seulement pour une demande encore en attente.
create function sign.renew_link(p_request uuid, p_file_url text, p_expires_on date)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v sign.requests := sign.my_request(p_request);
begin
  if v.status <> 'sent' then raise exception 'already_answered'; end if;
  if p_expires_on is null or p_expires_on < current_date or p_expires_on > current_date + 365
     or not sign.valid_file_url(p_file_url, v.file_path) then
    raise exception 'invalid_request';
  end if;
  update sign.requests set file_url = p_file_url, expires_on = p_expires_on where id = v.id;
  return sign.new_link(v.id);
end;
$$;

create function sign.cancel_request(p_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v sign.requests := sign.my_request(p_request);
begin
  if v.status <> 'sent' then raise exception 'already_answered'; end if;
  update sign.requests set status = 'canceled', canceled_at = now() where id = v.id;
  delete from sign.request_links where request_id = v.id;
end;
$$;

-- Supprime la demande ; rend le chemin du PDF, que l'app retire du stockage.
create function sign.delete_request(p_request uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v sign.requests := sign.my_request(p_request);
begin
  delete from sign.requests where id = v.id;
  return v.file_path;
end;
$$;

-- ── 5. Page de signature (sans compte) ───────────────────────────────────
create function sign.token_view_request(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v sign.requests := sign.request_by_token(p_token);
  v_state text;
begin
  if v.id is null then
    return jsonb_build_object('state', 'invalid');
  end if;
  v_state := case when v.status = 'sent' and v.expires_on < current_date then 'expired' else v.status end;
  return jsonb_build_object(
    'state', v_state, 'title', v.title, 'message', v.message, 'sender_name', v.sender_name,
    'signer_name', v.signer_name, 'file_name', v.file_name, 'file_size', v.file_size,
    'file_sha256', v.file_sha256, 'storage_etag', v.storage_etag,
    'file_url', case when v_state in ('sent', 'signed') then v.file_url end,
    'sent_at', v.sent_at, 'expires_on', v.expires_on,
    'signed_at', v.signed_at, 'signed_name', v.signed_name, 'signature_path', v.signature_path,
    'signer_ip', v.signer_ip, 'declined_at', v.declined_at, 'decline_reason', v.decline_reason);
end;
$$;

-- Adresse IP et navigateur de la personne qui répond (en-têtes de la requête).
-- L'adresse vient d'abord de cf-connecting-ip (posé par Cloudflare, devant
-- l'API), puis x-real-ip ; x-forwarded-for, que le navigateur peut remplir,
-- ne sert qu'en dernier recours. Le navigateur (user-agent) est déclaratif.
create function sign.request_trace()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_headers jsonb;
begin
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    v_headers := null;
  end;
  return jsonb_build_object(
    'ip', left(btrim(coalesce(
            nullif(v_headers ->> 'cf-connecting-ip', ''),
            nullif(v_headers ->> 'x-real-ip', ''),
            split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1))), 100),
    'agent', left(coalesce(v_headers ->> 'user-agent', ''), 500));
end;
$$;

-- La demande d'un lien, verrouillée et encore ouverte ; sinon l'erreur adaptée.
create function sign.open_request(p_token text)
returns sign.requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  v sign.requests;
begin
  select r.* into v from sign.request_links l join sign.requests r on r.id = l.request_id
   where l.token_hash = pg_catalog.sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
   for update of r;
  if not found then raise exception 'invalid_token'; end if;
  if v.status <> 'sent' then raise exception 'already_answered'; end if;
  if v.expires_on < current_date then raise exception 'expired'; end if;
  return v;
end;
$$;

create function sign.token_sign_request(p_token text, p_name text, p_signature text, p_consent boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v sign.requests := sign.open_request(p_token);
  v_trace jsonb := sign.request_trace();
begin
  if not coalesce(p_consent, false) then raise exception 'consent_required'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 200 then
    raise exception 'name_required';
  end if;
  if coalesce(p_signature, '') !~ '^M-?\d+ -?\d+( [ML]-?\d+ -?\d+)*$'
     or char_length(p_signature) > 50000 then
    raise exception 'signature_required';
  end if;
  update sign.requests
     set status = 'signed', signed_at = now(), signed_name = btrim(p_name),
         signature_path = p_signature, signer_ip = nullif(v_trace ->> 'ip', ''),
         signer_agent = nullif(v_trace ->> 'agent', '')
   where id = v.id;
  return sign.token_view_request(p_token);
end;
$$;

create function sign.token_decline_request(p_token text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v sign.requests := sign.open_request(p_token);
  v_trace jsonb := sign.request_trace();
begin
  update sign.requests
     set status = 'declined', declined_at = now(),
         decline_reason = nullif(left(btrim(coalesce(p_reason, '')), 1000), ''),
         signer_ip = nullif(v_trace ->> 'ip', ''), signer_agent = nullif(v_trace ->> 'agent', '')
   where id = v.id;
  return sign.token_view_request(p_token);
end;
$$;

-- ── 6. Passerelle Ra Sign → tableau de bord Ra Pilot ─────────────────────
-- Seulement les demandes de la personne connectée.
create function sign.pilot_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_month date := date_trunc('month', current_date)::date;
begin
  if v_user is null then raise exception 'forbidden'; end if;
  return (
    with mine as (select * from sign.requests r where r.user_id = v_user),
    waiting as (select * from mine where status = 'sent' and expires_on >= current_date),
    follow as (
      select * from waiting
       where sent_at::date < current_date - 7 or expires_on <= current_date + 3
    )
    select jsonb_build_object(
      'action_count', (select count(*) from follow),
      'actions', coalesce((select jsonb_agg(jsonb_build_object(
                    'kind', 'signature_to_follow_up', 'request_id', f.id, 'title', f.title,
                    'signer_name', f.signer_name, 'expires_on', f.expires_on)
                    order by f.expires_on, f.title)
                  from (select * from follow order by expires_on, title limit 10) f), '[]'::jsonb),
      'waiting_count', (select count(*) from waiting),
      'signed_month_count', (select count(*) from mine
                              where status = 'signed' and signed_at >= v_month)
    )
  );
end;
$$;

-- ── 7. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema sign from public, anon, authenticated;
grant execute on function
  sign.create_request(jsonb), sign.renew_link(uuid, text, date), sign.cancel_request(uuid),
  sign.delete_request(uuid), sign.pilot_dashboard(), sign.token_view_request(text),
  sign.token_sign_request(text, text, text, boolean), sign.token_decline_request(text, text)
to authenticated;
grant execute on function
  sign.token_view_request(text), sign.token_sign_request(text, text, text, boolean),
  sign.token_decline_request(text, text)
to anon;
