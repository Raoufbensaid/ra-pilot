-- Ra Support : demandes clients (formulaire public, discussion, saisie interne),
-- messages et notes internes, classement automatique par règles (sans IA
-- payante), règles d'automatisation, délais de première réponse (SLA),
-- satisfaction (CSAT), base de connaissances, réponses types.
-- Liens : Ra CRM (contact du demandeur), Ra Docs (pièces rattachées « ticket »).
--
-- Le public n'a jamais accès aux tables : il passe par cinq fonctions
-- (formulaire, dépôt limité en nombre, suivi, réponse, note) et par un jeton
-- de suivi dont seule l'empreinte est stockée.

-- ── 1. Tables ────────────────────────────────────────────────────────────
create table support.settings (
  org_id uuid primary key references pilot.organizations (id) on delete cascade,
  public_key text not null unique default translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/=', '-_'),
  form_enabled boolean not null default true,
  sla jsonb not null default '{"low": 2880, "normal": 1440, "high": 240, "urgent": 60}'::jsonb,
  next_number int not null default 1
);

create table support.tickets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  number int not null,
  subject text not null check (char_length(btrim(subject)) between 1 and 300),
  status text not null default 'new' check (status in ('new', 'open', 'pending', 'solved', 'closed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  category text not null default 'question' check (category in ('question', 'billing', 'account', 'bug', 'feature', 'other')),
  channel text not null default 'form' check (channel in ('form', 'chat', 'email', 'phone', 'internal')),
  requester_name text not null default '' check (char_length(requester_name) <= 200),
  requester_email text not null default '' check (char_length(requester_email) <= 200),
  assignee uuid references auth.users (id) on delete set null,
  token_hash bytea unique,
  sla_due_at timestamptz,
  first_response_at timestamptz,
  solved_at timestamptz,
  csat smallint check (csat between 1 and 5),
  csat_comment text not null default '' check (char_length(csat_comment) <= 1000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, number)
);
create index tickets_org on support.tickets (org_id, status, updated_at desc);
create index tickets_email on support.tickets (org_id, lower(requester_email), created_at);

create table support.messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references support.tickets (id) on delete cascade,
  author_kind text not null check (author_kind in ('agent', 'customer', 'system')),
  author_user_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 10000),
  internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index messages_ticket on support.messages (ticket_id, created_at);

create table support.articles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  body text not null check (char_length(body) <= 20000),
  category text not null default '' check (char_length(category) <= 80),
  published boolean not null default false,
  views int not null default 0,
  updated_at timestamptz not null default now()
);

create table support.macros (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  body text not null check (char_length(btrim(body)) between 1 and 10000)
);

create table support.rules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  keyword text not null check (char_length(btrim(keyword)) between 2 and 100),
  set_category text check (set_category in ('question', 'billing', 'account', 'bug', 'feature', 'other')),
  set_priority text check (set_priority in ('low', 'normal', 'high', 'urgent')),
  set_assignee uuid references auth.users (id) on delete set null,
  active boolean not null default true,
  position int not null default 0
);

create policy "tickets: membres" on support.tickets for select to authenticated using (pilot.is_member(org_id));
create policy "articles: membres" on support.articles for select to authenticated using (pilot.is_member(org_id));
create policy "macros: membres" on support.macros for select to authenticated using (pilot.is_member(org_id));
create policy "rules: managers" on support.rules for select to authenticated using (pilot.has_role(org_id, 'manager'));
revoke all on support.settings, support.messages from anon, authenticated;
revoke insert, update, delete, truncate on support.tickets, support.articles, support.macros, support.rules from anon, authenticated;
revoke select on support.tickets, support.articles, support.macros, support.rules from anon;
-- L'empreinte du jeton de suivi ne se lit jamais.
revoke select on support.tickets from authenticated;
grant select (id, org_id, number, subject, status, priority, category, channel, requester_name, requester_email, assignee,
              sla_due_at, first_response_at, solved_at, csat, csat_comment, created_by, created_at, updated_at)
  on support.tickets to authenticated;

-- ── 2. Aides internes ────────────────────────────────────────────────────
create function support.cfg(p_org uuid)
returns support.settings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v support.settings;
begin
  insert into support.settings (org_id) values (p_org) on conflict do nothing;
  select * into v from support.settings where org_id = p_org;
  return v;
end;
$$;

-- Même règles que @ra/support-core (classify) : mots-clés, sans IA.
create function support.auto_classify(p_text text, out category text, out priority text)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := ' ' || btrim(regexp_replace(lower(translate(coalesce(p_text, ''),
              'àâäáãéèêëíìîïóòôöõúùûüçñÀÂÄÁÃÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')),
              '[^a-z0-9]+', ' ', 'g')) || ' ';
begin
  category := case
    when support.has_any(v, array['factur', 'rembours', 'paiement', 'payer', 'preleve', 'prelevement', 'abonnement', 'tarif',
                                  'invoice', 'refund', 'charged', 'payment', 'billing', 'subscription']) then 'billing'
    when support.has_any(v, array['mot de passe', 'connexion', 'connecter', 'identifiant', 'mon compte', 'password', 'login',
                                  'log in', 'sign in', 'account']) then 'account'
    when support.has_any(v, array['panne', 'bug', 'erreur', 'marche pas', 'ne marche', 'fonctionne pas', 'plante', 'crash',
                                  'broken', 'error', 'not working', 'does not work', 'doesn t work']) then 'bug'
    when support.has_any(v, array['suggestion', 'idee', 'ameliorer', 'ajouter', 'fonctionnalite', 'feature', 'would be nice',
                                  'could you add']) then 'feature'
    else 'question' end;
  priority := case
    when support.has_any(v, array['urgent', 'bloque', 'panne', 'critique', 'asap', 'immediately', 'down', 'blocked', 'critical']) then 'urgent'
    when support.has_any(v, array['rembours', 'preleve', 'deux fois', 'double', 'impossible', 'twice', 'refund', 'cannot', 'can t']) then 'high'
    else 'normal' end;
end;
$$;

create function support.has_any(p_text text, p_words text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select exists (select 1 from unnest(p_words) w
                  where strpos(p_text, case when w like '% %' then ' ' || w || ' ' else ' ' || w end) > 0);
$$;

-- Crée la demande : numéro, classement, règles, délai, premier message.
create function support.open_ticket(p_org uuid, p_subject text, p_body text, p_name text, p_email text, p_channel text,
                                    p_category text, p_priority text, p_assignee uuid, p_token_hash bytea, p_by uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg support.settings;
  v_auto record;
  v_rule support.rules;
  v_cat text;
  v_prio text;
  v_assignee uuid := p_assignee;
  v_id uuid;
  v_number int;
  v_text text := coalesce(p_subject, '') || ' ' || coalesce(p_body, '');
begin
  perform support.cfg(p_org);
  select * into v_cfg from support.settings where org_id = p_org for update;
  v_number := v_cfg.next_number;
  update support.settings set next_number = next_number + 1 where org_id = p_org;
  v_auto := support.auto_classify(v_text);
  v_cat := coalesce(nullif(p_category, ''), v_auto.category);
  v_prio := coalesce(nullif(p_priority, ''), v_auto.priority);
  for v_rule in select * from support.rules where org_id = p_org and active order by position, name loop
    if strpos(lower(v_text), lower(btrim(v_rule.keyword))) > 0 then
      v_cat := coalesce(v_rule.set_category, v_cat);
      v_prio := coalesce(v_rule.set_priority, v_prio);
      if v_assignee is null and v_rule.set_assignee is not null and pilot.is_member_of(p_org, v_rule.set_assignee) then
        v_assignee := v_rule.set_assignee;
      end if;
    end if;
  end loop;
  begin
    insert into support.tickets (org_id, number, subject, priority, category, channel, requester_name, requester_email,
                                 assignee, token_hash, sla_due_at, created_by)
    values (p_org, v_number, btrim(p_subject), v_prio, v_cat, p_channel, btrim(coalesce(p_name, '')),
            lower(btrim(coalesce(p_email, ''))), v_assignee, p_token_hash,
            now() + make_interval(mins => coalesce((v_cfg.sla ->> v_prio)::int, 1440)), p_by)
    returning id into v_id;
    insert into support.messages (ticket_id, author_kind, author_user_id, body)
    values (v_id, case when p_by is null then 'customer' else 'agent' end, p_by, btrim(p_body));
  exception when check_violation or not_null_violation then raise exception 'invalid_ticket';
  end;
  perform pilot.emit(p_org, 'support', 'support.ticket_created', v_id::text,
                     jsonb_build_object('number', v_number, 'category', v_cat, 'priority', v_prio, 'channel', p_channel));
  if v_assignee is not null and v_assignee is distinct from p_by then
    perform pilot.notify(p_org, v_assignee, 'support', 'ticket_assigned', 'Demande n° ' || v_number || ' : ' || btrim(p_subject),
                         '', '/support/t/' || v_id);
  elsif p_by is null then
    perform pilot.notify_role(p_org, 'manager', 'support', 'ticket_new', 'Nouvelle demande n° ' || v_number,
                              btrim(p_subject), '/support/t/' || v_id);
  end if;
  return v_id;
end;
$$;

create function support.load(p_id uuid)
returns support.tickets
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v support.tickets;
begin
  select * into v from support.tickets where id = p_id;
  if v.id is null or not pilot.is_member(v.org_id) then raise exception 'not_found'; end if;
  return v;
end;
$$;

create function support.by_token(p_token text)
returns support.tickets
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v support.tickets;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{30,100}$' then raise exception 'invalid_link'; end if;
  select * into v from support.tickets where token_hash = extensions.digest(p_token, 'sha256');
  if v.id is null then raise exception 'invalid_link'; end if;
  return v;
end;
$$;

-- ── 3. Côté public (sans compte) ─────────────────────────────────────────
create function support.public_form(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v support.settings;
begin
  select * into v from support.settings where public_key = coalesce(p_key, '') and form_enabled;
  if v.org_id is null then raise exception 'invalid_link'; end if;
  return jsonb_build_object(
    'org_name', (select name from pilot.organizations where id = v.org_id),
    'articles', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'category', a.category)
                            order by a.category, a.title)
                          from (select * from support.articles where org_id = v.org_id and published limit 100) a), '[]'::jsonb));
end;
$$;

create function support.submit_public(p_key text, p_name text, p_email text, p_subject text, p_body text, p_channel text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v support.settings;
  v_token text := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
begin
  select * into v from support.settings where public_key = coalesce(p_key, '') and form_enabled;
  if v.org_id is null then raise exception 'invalid_link'; end if;
  if coalesce(p_channel, '') not in ('form', 'chat') then raise exception 'invalid_ticket'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 200
     or coalesce(lower(btrim(p_email)), '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or char_length(btrim(coalesce(p_subject, ''))) not between 1 and 300
     or char_length(btrim(coalesce(p_body, ''))) not between 1 and 10000 then
    raise exception 'invalid_ticket';
  end if;
  -- Limites contre les abus : 5 demandes par heure et par adresse, 30 par heure et par organisation.
  if (select count(*) from support.tickets where org_id = v.org_id and lower(requester_email) = lower(btrim(p_email))
        and created_by is null and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from support.tickets where org_id = v.org_id and created_by is null
           and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited';
  end if;
  perform support.open_ticket(v.org_id, p_subject, p_body, p_name, p_email, p_channel, null, null, null,
                              extensions.digest(v_token, 'sha256'), null);
  return v_token;
end;
$$;

create function support.public_ticket(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v support.tickets := support.by_token(p_token);
begin
  return jsonb_build_object(
    'number', v.number, 'subject', v.subject, 'status', v.status, 'created_at', v.created_at, 'csat', v.csat,
    'org_name', (select name from pilot.organizations where id = v.org_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('kind', m.author_kind, 'body', m.body, 'at', m.created_at,
                            'by', case when m.author_kind = 'agent' then coalesce(pilot.user_label(m.author_user_id), '') else v.requester_name end)
                            order by m.created_at)
                          from support.messages m where m.ticket_id = v.id and not m.internal), '[]'::jsonb));
end;
$$;

create function support.public_reply(p_token text, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v support.tickets := support.by_token(p_token);
begin
  if v.status = 'closed' then raise exception 'ticket_closed'; end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 10000 then raise exception 'invalid_message'; end if;
  if (select count(*) from support.messages where ticket_id = v.id and author_kind = 'customer'
        and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited';
  end if;
  insert into support.messages (ticket_id, author_kind, body) values (v.id, 'customer', btrim(p_body));
  update support.tickets set status = 'open', solved_at = null, updated_at = now() where id = v.id;
  perform pilot.emit(v.org_id, 'support', 'support.customer_replied', v.id::text, jsonb_build_object('number', v.number));
  if v.assignee is not null then
    perform pilot.notify(v.org_id, v.assignee, 'support', 'ticket_reply', 'Réponse du client · n° ' || v.number,
                         left(btrim(p_body), 200), '/support/t/' || v.id);
  else
    perform pilot.notify_role(v.org_id, 'manager', 'support', 'ticket_reply', 'Réponse du client · n° ' || v.number,
                              left(btrim(p_body), 200), '/support/t/' || v.id);
  end if;
end;
$$;

create function support.public_rate(p_token text, p_score int, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v support.tickets := support.by_token(p_token);
begin
  if v.status not in ('solved', 'closed') then raise exception 'not_solved'; end if;
  if v.csat is not null then raise exception 'already_rated'; end if;
  if p_score is null or p_score not between 1 and 5 then raise exception 'invalid_rating'; end if;
  update support.tickets set csat = p_score, csat_comment = left(coalesce(p_comment, ''), 1000) where id = v.id;
  perform pilot.emit(v.org_id, 'support', 'support.rated', v.id::text, jsonb_build_object('number', v.number, 'score', p_score));
end;
$$;

-- ── 4. Côté équipe ───────────────────────────────────────────────────────
create function support.tickets_list(p_org uuid, p_scope text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', t.id, 'number', t.number, 'subject', t.subject, 'status', t.status, 'priority', t.priority,
      'category', t.category, 'channel', t.channel, 'requester_name', t.requester_name, 'requester_email', t.requester_email,
      'assignee', t.assignee, 'assignee_label', coalesce(pilot.user_label(t.assignee), ''), 'sla_due_at', t.sla_due_at,
      'first_response_at', t.first_response_at, 'csat', t.csat, 'created_at', t.created_at, 'updated_at', t.updated_at,
      'last_kind', (select m.author_kind from support.messages m where m.ticket_id = t.id and not m.internal
                     order by m.created_at desc limit 1))
      order by case t.priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end, t.updated_at desc)
    from (select * from support.tickets x where x.org_id = p_org
            and case coalesce(p_scope, 'open')
                  when 'mine' then x.assignee = (select auth.uid()) and x.status not in ('solved', 'closed')
                  when 'unassigned' then x.assignee is null and x.status not in ('solved', 'closed')
                  when 'solved' then x.status in ('solved', 'closed')
                  when 'all' then true
                  else x.status not in ('solved', 'closed') end
          order by x.updated_at desc limit 500) t), '[]'::jsonb);
end;
$$;

create function support.ticket_get(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v support.tickets := support.load(p_id);
begin
  return to_jsonb(v) - 'token_hash' || jsonb_build_object(
    'assignee_label', coalesce(pilot.user_label(v.assignee), ''),
    'has_link', v.token_hash is not null,
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.author_kind, 'body', m.body,
                            'internal', m.internal, 'at', m.created_at,
                            'by', case when m.author_kind = 'customer' then v.requester_name
                                       else coalesce(pilot.user_label(m.author_user_id), '') end)
                            order by m.created_at)
                          from support.messages m where m.ticket_id = v.id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('number', h.number, 'id', h.id, 'subject', h.subject,
                           'status', h.status, 'created_at', h.created_at) order by h.created_at desc)
                         from (select * from support.tickets h where h.org_id = v.org_id and h.id <> v.id and v.requester_email <> ''
                                 and lower(h.requester_email) = lower(v.requester_email) order by h.created_at desc limit 10) h), '[]'::jsonb),
    'docs', (select count(*) from docs.documents d where d.org_id = v.org_id and d.entity_kind = 'ticket'
                and d.entity_id = v.id::text and d.archived_at is null and docs.can_read(d)));
end;
$$;

create function support.create_ticket(p_org uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assignee uuid;
begin
  perform pilot.require_role(p_org, 'member');
  begin
    v_assignee := nullif(p ->> 'assignee', '')::uuid;
  exception when others then raise exception 'invalid_ticket';
  end;
  if v_assignee is not null and not pilot.is_member_of(p_org, v_assignee) then raise exception 'not_member'; end if;
  if coalesce(p ->> 'channel', 'internal') not in ('email', 'phone', 'internal', 'chat', 'form')
     or char_length(btrim(coalesce(p ->> 'body', ''))) not between 1 and 10000
     or coalesce(p ->> 'requester_email', '') !~ '^$|^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_ticket';
  end if;
  return support.open_ticket(p_org, p ->> 'subject', p ->> 'body', p ->> 'requester_name', p ->> 'requester_email',
                             coalesce(p ->> 'channel', 'internal'), p ->> 'category', p ->> 'priority', v_assignee, null,
                             (select auth.uid()));
end;
$$;

create function support.reply(p_id uuid, p_body text, p_internal boolean, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v support.tickets := support.load(p_id);
  v_status text;
begin
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 10000 then raise exception 'invalid_message'; end if;
  if v.status = 'closed' then raise exception 'ticket_closed'; end if;
  insert into support.messages (ticket_id, author_kind, author_user_id, body, internal)
  values (p_id, 'agent', (select auth.uid()), btrim(p_body), coalesce(p_internal, false));
  v_status := coalesce(nullif(p_status, ''), case when coalesce(p_internal, false) then v.status else 'pending' end);
  if v_status not in ('new', 'open', 'pending', 'solved', 'closed') then raise exception 'invalid_status'; end if;
  update support.tickets set
    status = v_status,
    first_response_at = case when not coalesce(p_internal, false) then coalesce(first_response_at, now()) else first_response_at end,
    solved_at = case when v_status in ('solved', 'closed') then coalesce(solved_at, now()) end,
    assignee = coalesce(assignee, (select auth.uid())),
    updated_at = now()
  where id = p_id;
  if v_status = 'solved' and v.status <> 'solved' then
    perform pilot.emit(v.org_id, 'support', 'support.ticket_solved', p_id::text, jsonb_build_object('number', v.number));
  end if;
end;
$$;

create function support.update_ticket(p_id uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v support.tickets := support.load(p_id);
  v_assignee uuid := v.assignee;
  v_status text := coalesce(nullif(p ->> 'status', ''), v.status);
begin
  if p ? 'assignee' then
    begin
      v_assignee := nullif(p ->> 'assignee', '')::uuid;
    exception when others then raise exception 'invalid_ticket';
    end;
    if v_assignee is not null and not pilot.is_member_of(v.org_id, v_assignee) then raise exception 'not_member'; end if;
  end if;
  begin
    update support.tickets set
      status = v_status,
      priority = coalesce(nullif(p ->> 'priority', ''), priority),
      category = coalesce(nullif(p ->> 'category', ''), category),
      assignee = v_assignee,
      solved_at = case when v_status in ('solved', 'closed') then coalesce(solved_at, now()) end,
      updated_at = now()
    where id = p_id;
  exception when check_violation then raise exception 'invalid_ticket';
  end;
  if v_assignee is not null and v_assignee is distinct from v.assignee and v_assignee <> (select auth.uid()) then
    perform pilot.notify(v.org_id, v_assignee, 'support', 'ticket_assigned', 'Demande n° ' || v.number || ' : ' || v.subject,
                         '', '/support/t/' || p_id);
  end if;
  if v_status = 'solved' and v.status <> 'solved' then
    perform pilot.emit(v.org_id, 'support', 'support.ticket_solved', p_id::text, jsonb_build_object('number', v.number));
  end if;
end;
$$;

-- Nouveau lien de suivi pour le client (l'ancien cesse de marcher).
create function support.new_link(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v support.tickets := support.load(p_id);
  v_token text := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
begin
  update support.tickets set token_hash = extensions.digest(v_token, 'sha256') where id = v.id;
  return v_token;
end;
$$;

-- ── 5. Base de connaissances, réponses types, règles, réglages ───────────
create function support.articles_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(to_jsonb(a) order by a.category, a.title) from support.articles a where a.org_id = p_org), '[]'::jsonb);
end;
$$;

create function support.save_article(p_org uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  perform pilot.require_role(p_org, 'manager');
  if v_id is not null and not exists (select 1 from support.articles where id = v_id and org_id = p_org) then raise exception 'not_found'; end if;
  begin
    if v_id is null then
      insert into support.articles (org_id, title, body, category, published)
      values (p_org, btrim(p ->> 'title'), coalesce(p ->> 'body', ''), coalesce(p ->> 'category', ''),
              coalesce((p ->> 'published')::boolean, false))
      returning id into v_id;
    else
      update support.articles set title = btrim(p ->> 'title'), body = coalesce(p ->> 'body', ''),
             category = coalesce(p ->> 'category', ''), published = coalesce((p ->> 'published')::boolean, false), updated_at = now()
       where id = v_id;
    end if;
  exception when others then raise exception 'invalid_article';
  end;
  return v_id;
end;
$$;

create function support.delete_article(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select org_id into v_org from support.articles where id = p_id;
  if v_org is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_org, 'manager');
  delete from support.articles where id = p_id;
end;
$$;

create function support.macros_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(to_jsonb(m) order by m.title) from support.macros m where m.org_id = p_org), '[]'::jsonb);
end;
$$;

create function support.save_macro(p_org uuid, p_id uuid, p_title text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  perform pilot.require_role(p_org, 'manager');
  if v_id is not null and not exists (select 1 from support.macros where id = v_id and org_id = p_org) then raise exception 'not_found'; end if;
  begin
    if v_id is null then
      insert into support.macros (org_id, title, body) values (p_org, btrim(p_title), btrim(p_body)) returning id into v_id;
    else
      update support.macros set title = btrim(p_title), body = btrim(p_body) where id = v_id;
    end if;
  exception when others then raise exception 'invalid_macro';
  end;
  return v_id;
end;
$$;

create function support.delete_macro(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select org_id into v_org from support.macros where id = p_id;
  if v_org is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_org, 'manager');
  delete from support.macros where id = p_id;
end;
$$;

create function support.rules_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  return coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('assignee_label', coalesce(pilot.user_label(r.set_assignee), ''))
                     order by r.position, r.name) from support.rules r where r.org_id = p_org), '[]'::jsonb);
end;
$$;

create function support.save_rule(p_org uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_assignee uuid;
begin
  perform pilot.require_role(p_org, 'manager');
  if v_id is not null and not exists (select 1 from support.rules where id = v_id and org_id = p_org) then raise exception 'not_found'; end if;
  begin
    v_assignee := nullif(p ->> 'set_assignee', '')::uuid;
  exception when others then raise exception 'invalid_rule';
  end;
  if v_assignee is not null and not pilot.is_member_of(p_org, v_assignee) then raise exception 'not_member'; end if;
  begin
    if v_id is null then
      insert into support.rules (org_id, name, keyword, set_category, set_priority, set_assignee, active, position)
      values (p_org, btrim(p ->> 'name'), btrim(p ->> 'keyword'), nullif(p ->> 'set_category', ''), nullif(p ->> 'set_priority', ''),
              v_assignee, coalesce((p ->> 'active')::boolean, true), coalesce((p ->> 'position')::int, 0))
      returning id into v_id;
    else
      update support.rules set name = btrim(p ->> 'name'), keyword = btrim(p ->> 'keyword'),
             set_category = nullif(p ->> 'set_category', ''), set_priority = nullif(p ->> 'set_priority', ''),
             set_assignee = v_assignee, active = coalesce((p ->> 'active')::boolean, true),
             position = coalesce((p ->> 'position')::int, 0)
       where id = v_id;
    end if;
  exception when others then raise exception 'invalid_rule';
  end;
  perform pilot.audit(p_org, 'support', 'support.rule_saved', 'rule', v_id::text, jsonb_build_object('keyword', p ->> 'keyword'));
  return v_id;
end;
$$;

create function support.delete_rule(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select org_id into v_org from support.rules where id = p_id;
  if v_org is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_org, 'manager');
  delete from support.rules where id = p_id;
  perform pilot.audit(v_org, 'support', 'support.rule_deleted', 'rule', p_id::text);
end;
$$;

create function support.get_settings(p_org uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v support.settings;
begin
  perform pilot.require_role(p_org, 'member');
  v := support.cfg(p_org);
  return jsonb_build_object('form_enabled', v.form_enabled, 'sla', v.sla,
                            'public_key', case when pilot.has_role(p_org, 'admin') then v.public_key end);
end;
$$;

create function support.save_settings(p_org uuid, p_form_enabled boolean, p_sla jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'admin');
  perform support.cfg(p_org);
  if p_sla is null or exists (select 1 from unnest(array['low', 'normal', 'high', 'urgent']) k
                               where coalesce((p_sla ->> k)::int, 0) not between 5 and 43200) then
    raise exception 'invalid_settings';
  end if;
  update support.settings set form_enabled = coalesce(p_form_enabled, true),
         sla = jsonb_build_object('low', (p_sla ->> 'low')::int, 'normal', (p_sla ->> 'normal')::int,
                                  'high', (p_sla ->> 'high')::int, 'urgent', (p_sla ->> 'urgent')::int)
   where org_id = p_org;
  perform pilot.audit(p_org, 'support', 'support.settings', 'settings', p_org::text, p_sla);
end;
$$;

create function support.rotate_key(p_org uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v text := translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/=', '-_');
begin
  perform pilot.require_role(p_org, 'admin');
  perform support.cfg(p_org);
  update support.settings set public_key = v where org_id = p_org;
  perform pilot.audit(p_org, 'support', 'support.key_rotated', 'settings', p_org::text);
  return v;
end;
$$;

-- ── 6. Statistiques et lien Ra CRM ───────────────────────────────────────
create function support.stats(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return jsonb_build_object(
    'open', (select count(*) from support.tickets where org_id = p_org and status not in ('solved', 'closed')),
    'unassigned', (select count(*) from support.tickets where org_id = p_org and status not in ('solved', 'closed') and assignee is null),
    'breached', (select count(*) from support.tickets where org_id = p_org and status not in ('solved', 'closed')
                   and first_response_at is null and sla_due_at < now()),
    'created_30d', (select count(*) from support.tickets where org_id = p_org and created_at > now() - interval '30 days'),
    'solved_30d', (select count(*) from support.tickets where org_id = p_org and solved_at > now() - interval '30 days'),
    'first_response_min', (select round(avg(extract(epoch from first_response_at - created_at) / 60)) from support.tickets
                            where org_id = p_org and first_response_at is not null and created_at > now() - interval '30 days'),
    'resolution_min', (select round(avg(extract(epoch from solved_at - created_at) / 60)) from support.tickets
                        where org_id = p_org and solved_at is not null and created_at > now() - interval '30 days'),
    'sla_met_pct', (select round(100.0 * count(*) filter (where first_response_at <= sla_due_at) / nullif(count(*), 0))
                     from support.tickets where org_id = p_org and first_response_at is not null
                      and created_at > now() - interval '30 days'),
    'csat', (select round(avg(csat), 1) from support.tickets where org_id = p_org and csat is not null
              and created_at > now() - interval '90 days'),
    'csat_count', (select count(*) from support.tickets where org_id = p_org and csat is not null and created_at > now() - interval '90 days'),
    'by_category', coalesce((select jsonb_agg(jsonb_build_object('category', category, 'count', n) order by n desc)
                              from (select category, count(*) n from support.tickets where org_id = p_org
                                      and created_at > now() - interval '30 days' group by 1) x), '[]'::jsonb),
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('day', d, 'count', n) order by d)
                         from (select created_at::date d, count(*) n from support.tickets where org_id = p_org
                                 and created_at > now() - interval '14 days' group by 1) x), '[]'::jsonb));
end;
$$;

-- Ra CRM est personnel : on cherche le demandeur dans le carnet de la personne connectée.
create function support.crm_match(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v support.tickets := support.load(p_id);
begin
  if v.requester_email = '' then return null; end if;
  return (select jsonb_build_object('id', c.id, 'name', c.name, 'company', c.company, 'status', c.status,
                   'open_deals', (select count(*) from crm.deals d where d.contact_id = c.id and d.stage not in ('won', 'lost')),
                   'won_cents', (select coalesce(sum(d.amount_cents), 0) from crm.deals d where d.contact_id = c.id and d.stage = 'won'))
            from crm.contacts c where c.user_id = (select auth.uid()) and lower(c.email) = v.requester_email
              and c.archived_at is null order by c.created_at limit 1);
end;
$$;

create function support.to_crm(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v support.tickets := support.load(p_id);
  v_id uuid;
begin
  if v.requester_email = '' or v.requester_name = '' then raise exception 'invalid_ticket'; end if;
  select id into v_id from crm.contacts where user_id = (select auth.uid()) and lower(email) = v.requester_email and archived_at is null limit 1;
  if v_id is not null then return v_id; end if;
  insert into crm.contacts (user_id, name, email, notes, status)
  values ((select auth.uid()), v.requester_name, v.requester_email, 'Ajouté depuis Ra Support, demande n° ' || v.number, 'prospect')
  returning id into v_id;
  return v_id;
end;
$$;

-- ── 7. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema support from public, anon, authenticated;
grant execute on function
  support.public_form(text), support.submit_public(text, text, text, text, text, text), support.public_ticket(text),
  support.public_reply(text, text), support.public_rate(text, int, text)
to anon, authenticated;
grant execute on function
  support.tickets_list(uuid, text), support.ticket_get(uuid), support.create_ticket(uuid, jsonb),
  support.reply(uuid, text, boolean, text), support.update_ticket(uuid, jsonb), support.new_link(uuid),
  support.articles_list(uuid), support.save_article(uuid, uuid, jsonb), support.delete_article(uuid),
  support.macros_list(uuid), support.save_macro(uuid, uuid, text, text), support.delete_macro(uuid),
  support.rules_list(uuid), support.save_rule(uuid, uuid, jsonb), support.delete_rule(uuid),
  support.get_settings(uuid), support.save_settings(uuid, boolean, jsonb), support.rotate_key(uuid),
  support.stats(uuid), support.crm_match(uuid), support.to_crm(uuid)
to authenticated;
