-- Ra Devis V1 : entreprise, clients, devis, lien public de réponse, passerelle
-- vers le tableau de bord Ra Pilot.
--
-- Règles (les mêmes que @ra/devis-core) :
-- - centimes entiers, prix HT, TVA en points de base (2000 = 20 %) ;
-- - total d'une ligne = arrondi(quantité × prix), quantité à 3 décimales ;
-- - TVA par taux, sur la somme des lignes du taux, arrondie une fois ;
-- - franchise de TVA : aucune TVA ;
-- - numéro D-AAAA-NNNN attribué à l'envoi, suite continue par année et par compte ;
-- - un devis envoyé est figé (lignes, totaux, entreprise et client copiés).
-- Les tables ne s'écrivent que par les fonctions ci-dessous.

-- ── 1. Tables ────────────────────────────────────────────────────────────
create table devis.company (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 200),
  address text not null default '' check (char_length(address) <= 500),
  siret text not null default '' check (char_length(siret) <= 40),
  vat_number text not null default '' check (char_length(vat_number) <= 40),
  email text not null default '' check (char_length(email) <= 200),
  phone text not null default '' check (char_length(phone) <= 40),
  vat_applicable boolean not null default false,
  payment_terms text not null default '' check (char_length(payment_terms) <= 500),
  validity_days integer not null default 30 check (validity_days between 1 and 365),
  updated_at timestamptz not null default now()
);

create table devis.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  company text not null default '' check (char_length(company) <= 200),
  email text not null default '' check (char_length(email) <= 200),
  phone text not null default '' check (char_length(phone) <= 40),
  address text not null default '' check (char_length(address) <= 500),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clients_user on devis.clients (user_id, name);

create table devis.counters (
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null,
  last integer not null default 0,
  primary key (user_id, year)
);

create table devis.quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid references devis.clients (id) on delete set null,
  number text,
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'refused')),
  title text not null default '' check (char_length(title) <= 200),
  issued_on date not null default current_date,
  valid_until date not null,
  notes text not null default '' check (char_length(notes) <= 2000),
  vat_applicable boolean not null,
  ht_cents bigint not null default 0,
  vat_cents bigint not null default 0,
  ttc_cents bigint not null default 0,
  vat_by_rate jsonb not null default '[]'::jsonb,
  company_snapshot jsonb,
  client_snapshot jsonb,
  sent_at timestamptz,
  responded_at timestamptz,
  responder_name text check (responder_name is null or char_length(responder_name) <= 200),
  response_via text check (response_via in ('link', 'owner')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, number),
  check (valid_until >= issued_on)
);
create index quotes_user on devis.quotes (user_id, created_at desc);

create table devis.quote_lines (
  quote_id uuid not null references devis.quotes (id) on delete cascade,
  position smallint not null,
  label text not null check (char_length(btrim(label)) between 1 and 500),
  quantity numeric(12, 3) not null check (quantity > 0),
  unit text not null default '' check (char_length(unit) <= 20),
  unit_price_cents bigint not null check (unit_price_cents between 0 and 100000000000),
  vat_rate integer not null check (vat_rate in (0, 550, 1000, 2000)),
  primary key (quote_id, position)
);

create table devis.quote_links (
  quote_id uuid primary key references devis.quotes (id) on delete cascade,
  token_hash bytea not null unique,
  created_at timestamptz not null default now()
);

-- Lecture seule pour les clients de l'API, chacun ses lignes.
revoke insert, update, delete, truncate on all tables in schema devis from anon, authenticated;
revoke all on devis.counters, devis.quote_links from anon, authenticated;
revoke select on all tables in schema devis from anon;

create policy company_own on devis.company for select to authenticated
  using (user_id = (select auth.uid()));
create policy clients_own on devis.clients for select to authenticated
  using (user_id = (select auth.uid()));
create policy quotes_own on devis.quotes for select to authenticated
  using (user_id = (select auth.uid()));
create policy quote_lines_own on devis.quote_lines for select to authenticated
  using (exists (select 1 from devis.quotes q
                  where q.id = quote_id and q.user_id = (select auth.uid())));

-- ── 2. Calculs (mêmes règles que @ra/devis-core) ─────────────────────────
create function devis.line_total(p_quantity numeric, p_price bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select floor(p_quantity * p_price + 0.5)::bigint;
$$;

-- Recalcule et enregistre les totaux d'un devis à partir de ses lignes.
create function devis.refresh_totals(p_quote uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_vat_applicable boolean;
  v_ht bigint;
  v_parts jsonb;
  v_vat bigint;
begin
  select q.vat_applicable into v_vat_applicable from devis.quotes q where q.id = p_quote;
  select coalesce(sum(devis.line_total(l.quantity, l.unit_price_cents)), 0)
    into v_ht from devis.quote_lines l where l.quote_id = p_quote;
  if v_vat_applicable then
    select coalesce(jsonb_agg(jsonb_build_object('rate', rate, 'base_cents', base,
                                                 'vat_cents', floor((base * rate + 5000) / 10000)::bigint)
                              order by rate), '[]'::jsonb),
           coalesce(sum(floor((base * rate + 5000) / 10000)::bigint), 0)
      into v_parts, v_vat
      from (select l.vat_rate as rate, sum(devis.line_total(l.quantity, l.unit_price_cents)) as base
              from devis.quote_lines l
             where l.quote_id = p_quote and l.vat_rate > 0
             group by l.vat_rate) x;
  else
    v_parts := '[]'::jsonb;
    v_vat := 0;
  end if;
  update devis.quotes
     set ht_cents = v_ht, vat_cents = v_vat, ttc_cents = v_ht + v_vat, vat_by_rate = v_parts
   where id = p_quote;
end;
$$;

-- Le devis de la personne connectée, verrouillé ; sinon « not_found ».
create function devis.my_quote(p_quote uuid)
returns devis.quotes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v devis.quotes;
begin
  select * into v from devis.quotes q
   where q.id = p_quote and q.user_id = (select auth.uid())
   for update;
  if not found then
    raise exception 'not_found';
  end if;
  return v;
end;
$$;

-- ── 3. Entreprise et clients ─────────────────────────────────────────────
create function devis.save_company(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'forbidden'; end if;
  insert into devis.company as c (user_id, name, address, siret, vat_number, email, phone,
                                  vat_applicable, payment_terms, validity_days, updated_at)
  values (v_user, btrim(coalesce(p ->> 'name', '')), btrim(coalesce(p ->> 'address', '')),
          btrim(coalesce(p ->> 'siret', '')), btrim(coalesce(p ->> 'vat_number', '')),
          btrim(coalesce(p ->> 'email', '')), btrim(coalesce(p ->> 'phone', '')),
          coalesce((p ->> 'vat_applicable')::boolean, false),
          btrim(coalesce(p ->> 'payment_terms', '')),
          coalesce((p ->> 'validity_days')::integer, 30), now())
  on conflict (user_id) do update
     set name = excluded.name, address = excluded.address, siret = excluded.siret,
         vat_number = excluded.vat_number, email = excluded.email, phone = excluded.phone,
         vat_applicable = excluded.vat_applicable, payment_terms = excluded.payment_terms,
         validity_days = excluded.validity_days, updated_at = now();
end;
$$;

create function devis.save_client(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid := nullif(p ->> 'id', '')::uuid;
begin
  if v_user is null then raise exception 'forbidden'; end if;
  if v_id is null then
    insert into devis.clients (user_id, name, company, email, phone, address)
    values (v_user, btrim(coalesce(p ->> 'name', '')), btrim(coalesce(p ->> 'company', '')),
            btrim(coalesce(p ->> 'email', '')), btrim(coalesce(p ->> 'phone', '')),
            btrim(coalesce(p ->> 'address', '')))
    returning id into v_id;
  else
    update devis.clients
       set name = btrim(coalesce(p ->> 'name', '')), company = btrim(coalesce(p ->> 'company', '')),
           email = btrim(coalesce(p ->> 'email', '')), phone = btrim(coalesce(p ->> 'phone', '')),
           address = btrim(coalesce(p ->> 'address', '')), updated_at = now()
     where id = v_id and user_id = v_user;
    if not found then raise exception 'not_found'; end if;
  end if;
  return v_id;
end;
$$;

-- Archive un client : il disparaît de la liste, ses devis restent intacts.
create function devis.archive_client(p_client uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update devis.clients set archived_at = now(), updated_at = now()
   where id = p_client and user_id = (select auth.uid()) and archived_at is null;
  if not found then raise exception 'not_found'; end if;
end;
$$;

-- ── 4. Devis ─────────────────────────────────────────────────────────────
-- Crée ou modifie un brouillon : client, titre, dates, notes et lignes.
create function devis.save_quote(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_quote devis.quotes;
  v_client uuid := nullif(p ->> 'client_id', '')::uuid;
  v_issued date := coalesce((p ->> 'issued_on')::date, current_date);
  v_valid date;
  v_company devis.company;
  v_line jsonb;
  v_pos integer := 0;
begin
  if v_user is null then raise exception 'forbidden'; end if;
  if v_client is not null and not exists (
       select 1 from devis.clients c where c.id = v_client and c.user_id = v_user) then
    raise exception 'not_found';
  end if;
  if jsonb_typeof(coalesce(p -> 'lines', '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p -> 'lines', '[]'::jsonb)) > 200 then
    raise exception 'invalid_quote';
  end if;
  select * into v_company from devis.company c where c.user_id = v_user;
  v_valid := coalesce((p ->> 'valid_until')::date,
                      v_issued + coalesce(v_company.validity_days, 30));
  if v_valid < v_issued then raise exception 'invalid_quote'; end if;

  if v_id is null then
    insert into devis.quotes (user_id, client_id, title, issued_on, valid_until, notes, vat_applicable)
    values (v_user, v_client, btrim(coalesce(p ->> 'title', '')), v_issued, v_valid,
            coalesce(p ->> 'notes', ''), coalesce(v_company.vat_applicable, false))
    returning id into v_id;
  else
    v_quote := devis.my_quote(v_id);
    if v_quote.status <> 'draft' then raise exception 'quote_locked'; end if;
    update devis.quotes
       set client_id = v_client, title = btrim(coalesce(p ->> 'title', '')), issued_on = v_issued,
           valid_until = v_valid, notes = coalesce(p ->> 'notes', ''),
           vat_applicable = coalesce(v_company.vat_applicable, false), updated_at = now()
     where id = v_id;
    delete from devis.quote_lines where quote_id = v_id;
  end if;

  for v_line in select * from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) loop
    v_pos := v_pos + 1;
    begin
      insert into devis.quote_lines (quote_id, position, label, quantity, unit, unit_price_cents, vat_rate)
      values (v_id, v_pos, btrim(v_line ->> 'label'), round((v_line ->> 'quantity')::numeric, 3),
              btrim(coalesce(v_line ->> 'unit', '')), (v_line ->> 'unit_price_cents')::bigint,
              coalesce((v_line ->> 'vat_rate')::integer, 0));
    exception when check_violation or not_null_violation or invalid_text_representation
                   or numeric_value_out_of_range then
      raise exception 'invalid_quote';
    end;
  end loop;
  perform devis.refresh_totals(v_id);
  return v_id;
end;
$$;

create function devis.delete_quote(p_quote uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v devis.quotes := devis.my_quote(p_quote);
begin
  if v.status <> 'draft' then raise exception 'quote_locked'; end if;
  delete from devis.quotes where id = p_quote;
end;
$$;

-- Nouveau brouillon à partir d'un devis (même client, mêmes lignes, dates du jour).
create function devis.duplicate_quote(p_quote uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v devis.quotes := devis.my_quote(p_quote);
  v_days integer;
  v_id uuid;
begin
  select coalesce(c.validity_days, 30) into v_days from devis.company c where c.user_id = v.user_id;
  insert into devis.quotes (user_id, client_id, title, issued_on, valid_until, notes, vat_applicable)
  values (v.user_id,
          (select c.id from devis.clients c where c.id = v.client_id and c.archived_at is null),
          v.title, current_date, current_date + coalesce(v_days, 30), v.notes,
          coalesce((select c.vat_applicable from devis.company c where c.user_id = v.user_id), false))
  returning id into v_id;
  insert into devis.quote_lines (quote_id, position, label, quantity, unit, unit_price_cents, vat_rate)
  select v_id, l.position, l.label, l.quantity, l.unit, l.unit_price_cents, l.vat_rate
    from devis.quote_lines l where l.quote_id = p_quote;
  perform devis.refresh_totals(v_id);
  return v_id;
end;
$$;

-- Nouveau lien de réponse ; renvoie le jeton en clair (seule son empreinte est gardée).
create function devis.new_link(p_quote uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
begin
  insert into devis.quote_links (quote_id, token_hash)
  values (p_quote, pg_catalog.sha256(convert_to(v_token, 'UTF8')))
  on conflict (quote_id) do update set token_hash = excluded.token_hash, created_at = now();
  return v_token;
end;
$$;

-- Envoie un brouillon : numéro définitif, devis figé, lien de réponse.
create function devis.send_quote(p_quote uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v devis.quotes := devis.my_quote(p_quote);
  v_company devis.company;
  v_client devis.clients;
  v_year integer := extract(year from current_date)::integer;
  v_seq integer;
  v_number text;
begin
  if v.status <> 'draft' then raise exception 'quote_locked'; end if;
  select * into v_company from devis.company c where c.user_id = v.user_id;
  if v_company.user_id is null or btrim(v_company.name) = '' then
    raise exception 'company_missing';
  end if;
  select * into v_client from devis.clients c where c.id = v.client_id;
  if v_client.id is null
     or not exists (select 1 from devis.quote_lines l where l.quote_id = p_quote) then
    raise exception 'invalid_quote';
  end if;

  -- La TVA suit le réglage de l'entreprise au moment de l'envoi.
  update devis.quotes set vat_applicable = v_company.vat_applicable where id = p_quote;
  perform devis.refresh_totals(p_quote);

  insert into devis.counters as k (user_id, year, last) values (v.user_id, v_year, 1)
  on conflict (user_id, year) do update set last = k.last + 1
  returning last into v_seq;
  v_number := format('D-%s-%s', v_year, lpad(v_seq::text, 4, '0'));

  update devis.quotes
     set number = v_number, status = 'sent', sent_at = now(), updated_at = now(),
         issued_on = current_date,
         valid_until = greatest(valid_until, current_date),
         company_snapshot = jsonb_build_object(
           'name', v_company.name, 'address', v_company.address, 'siret', v_company.siret,
           'vat_number', v_company.vat_number, 'email', v_company.email, 'phone', v_company.phone,
           'payment_terms', v_company.payment_terms),
         client_snapshot = jsonb_build_object(
           'name', v_client.name, 'company', v_client.company, 'email', v_client.email,
           'phone', v_client.phone, 'address', v_client.address)
   where id = p_quote;
  return jsonb_build_object('number', v_number, 'token', devis.new_link(p_quote));
end;
$$;

-- Nouveau lien pour un devis envoyé (l'ancien ne marche plus).
create function devis.renew_link(p_quote uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v devis.quotes := devis.my_quote(p_quote);
begin
  if v.status <> 'sent' then raise exception 'quote_locked'; end if;
  return devis.new_link(p_quote);
end;
$$;

-- Réponse notée par toi (accord par téléphone…), ou retour à « envoyé ».
create function devis.set_quote_status(p_quote uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v devis.quotes := devis.my_quote(p_quote);
begin
  if v.status = 'draft' or p_status not in ('sent', 'accepted', 'refused') then
    raise exception 'invalid_status';
  end if;
  update devis.quotes
     set status = p_status,
         responded_at = case when p_status = 'sent' then null else now() end,
         responder_name = null,
         response_via = case when p_status = 'sent' then null else 'owner' end,
         updated_at = now()
   where id = p_quote;
end;
$$;

-- ── 5. Page publique (sans compte) ───────────────────────────────────────
create function devis.quote_by_token(p_token text)
returns devis.quotes
language sql
stable
security definer
set search_path = ''
as $$
  select q.* from devis.quote_links k
    join devis.quotes q on q.id = k.quote_id
   where k.token_hash = pg_catalog.sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
     and q.status <> 'draft';
$$;

create function devis.token_view_quote(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v devis.quotes := devis.quote_by_token(p_token);
begin
  if v.id is null then
    return jsonb_build_object('state', 'invalid');
  end if;
  return jsonb_build_object(
    'state', case when v.status = 'sent' and v.valid_until < current_date then 'expired' else v.status end,
    'number', v.number, 'title', v.title, 'issued_on', v.issued_on, 'valid_until', v.valid_until,
    'notes', v.notes, 'vat_applicable', v.vat_applicable,
    'ht_cents', v.ht_cents, 'vat_cents', v.vat_cents, 'ttc_cents', v.ttc_cents,
    'vat_by_rate', v.vat_by_rate, 'company', v.company_snapshot, 'client', v.client_snapshot,
    'responded_at', v.responded_at, 'responder_name', v.responder_name,
    'lines', coalesce((select jsonb_agg(jsonb_build_object(
                 'label', l.label, 'quantity', l.quantity, 'unit', l.unit,
                 'unit_price_cents', l.unit_price_cents, 'vat_rate', l.vat_rate,
                 'total_cents', devis.line_total(l.quantity, l.unit_price_cents)) order by l.position)
               from devis.quote_lines l where l.quote_id = v.id), '[]'::jsonb));
end;
$$;

create function devis.token_respond_quote(p_token text, p_accept boolean, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v devis.quotes := devis.quote_by_token(p_token);
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v.id is null then raise exception 'invalid_token'; end if;
  if v.status <> 'sent' then raise exception 'already_answered'; end if;
  if v.valid_until < current_date then raise exception 'expired'; end if;
  if p_accept and (char_length(v_name) < 2 or char_length(v_name) > 200) then
    raise exception 'name_required';
  end if;
  update devis.quotes
     set status = case when p_accept then 'accepted' else 'refused' end,
         responded_at = now(), responder_name = nullif(v_name, ''), response_via = 'link',
         updated_at = now()
   where id = v.id and status = 'sent';
  return devis.token_view_quote(p_token);
end;
$$;

-- ── 6. Passerelle Ra Devis → tableau de bord Ra Pilot ────────────────────
-- Seulement les devis de la personne connectée.
create function devis.pilot_dashboard()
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
    with mine as (
      select q.*, coalesce(q.client_snapshot ->> 'name', '') as client_name
        from devis.quotes q where q.user_id = v_user
    ),
    follow as (
      select * from mine
       where status = 'sent' and valid_until >= current_date
         and (sent_at::date < current_date - 7 or valid_until <= current_date + 7)
    ),
    answered as (
      select * from mine
       where status in ('accepted', 'refused') and responded_at >= now() - interval '90 days'
    )
    select jsonb_build_object(
      'action_count', (select count(*) from follow),
      'actions', coalesce((select jsonb_agg(jsonb_build_object(
                    'kind', 'quote_to_follow_up', 'quote_id', f.id, 'number', f.number,
                    'client_name', f.client_name, 'amount_cents', f.ttc_cents,
                    'valid_until', f.valid_until) order by f.valid_until, f.number)
                  from (select * from follow order by valid_until, number limit 10) f), '[]'::jsonb),
      'pending_cents', (select coalesce(sum(ttc_cents), 0) from mine
                         where status = 'sent' and valid_until >= current_date),
      'pending_count', (select count(*) from mine where status = 'sent' and valid_until >= current_date),
      'accepted_month_cents', (select coalesce(sum(ttc_cents), 0) from mine
                                where status = 'accepted' and responded_at >= v_month),
      'accepted_month_count', (select count(*) from mine
                                where status = 'accepted' and responded_at >= v_month),
      'answered_90', (select count(*) from answered),
      'accepted_90', (select count(*) from answered where status = 'accepted')
    )
  );
end;
$$;

-- ── 7. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema devis from public, anon, authenticated;
grant execute on function
  devis.save_company(jsonb), devis.save_client(jsonb), devis.archive_client(uuid),
  devis.save_quote(jsonb), devis.delete_quote(uuid), devis.duplicate_quote(uuid),
  devis.send_quote(uuid), devis.renew_link(uuid), devis.set_quote_status(uuid, text),
  devis.pilot_dashboard(), devis.token_view_quote(text), devis.token_respond_quote(text, boolean, text)
to authenticated;
grant execute on function devis.token_view_quote(text), devis.token_respond_quote(text, boolean, text)
to anon;
