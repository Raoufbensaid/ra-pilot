-- Socle commun des apps d'entreprise de Ra Pilot (espace pilot) :
-- organisations, rôles, équipes, invitations, journal d'audit, notifications
-- et événements (lus par Ra Flow). Crée aussi les espaces des dix nouvelles
-- apps, avec les mêmes garde-fous que les autres (RLS d'office, fonctions
-- fermées par défaut).
--
-- Rôles, du plus faible au plus fort : member < manager < admin < owner.
-- - member  : utilise les apps, voit ses propres données sensibles ;
-- - manager : valide (heures, notes de frais, plannings, achats) ;
-- - admin   : gère l'organisation, les membres et les réglages ;
-- - owner   : comme admin ; une organisation garde toujours au moins un owner.
-- Les données de Budget, Devis, Sign et CRM restent rattachées à chaque compte
-- (inchangées) ; les nouvelles apps rattachent les leurs à une organisation.

-- ── 1. Espaces des nouvelles apps ────────────────────────────────────────
create schema timeclock;   -- Ra Time
create schema expense;     -- Ra Expense
create schema stock;       -- Ra Stock
create schema project;     -- Ra Project
create schema support;     -- Ra Support
create schema planning;    -- Ra Planning
create schema rh;          -- Ra RH
create schema achats;      -- Ra Achats
create schema docs;        -- Ra Docs
create schema flow;        -- Ra Flow

grant usage on schema timeclock, expense, stock, project, support, planning, rh, achats, docs, flow
  to anon, authenticated, service_role;
alter default privileges in schema timeclock, expense, stock, project, support, planning, rh, achats, docs, flow
  grant all on tables to anon, authenticated, service_role;
alter default privileges in schema timeclock, expense, stock, project, support, planning, rh, achats, docs, flow
  grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema timeclock, expense, stock, project, support, planning, rh, achats, docs, flow
  grant execute on functions to service_role;

-- La RLS s'active d'office dans les nouveaux espaces aussi.
do $$
declare
  v_def text := pg_get_functiondef('public.rls_auto_enable()'::regprocedure);
  v_new text := replace(v_def,
    'IN (''public'', ''pilot'', ''budget'', ''crm'', ''devis'', ''sign'')',
    'IN (''public'', ''pilot'', ''budget'', ''crm'', ''devis'', ''sign'', ''timeclock'', ''expense'', ''stock'', ''project'', ''support'', ''planning'', ''rh'', ''achats'', ''docs'', ''flow'')');
begin
  if v_new = v_def then
    raise exception 'rls_auto_enable : liste des espaces introuvable';
  end if;
  execute v_new;
end $$;

insert into pilot.apps (id, name) values
  ('time', 'Ra Time'), ('expense', 'Ra Expense'), ('stock', 'Ra Stock'),
  ('project', 'Ra Project'), ('support', 'Ra Support'), ('planning', 'Ra Planning'),
  ('rh', 'Ra RH'), ('achats', 'Ra Achats'), ('docs', 'Ra Docs'), ('flow', 'Ra Flow');

-- ── 2. Organisations et membres ──────────────────────────────────────────
create table pilot.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  personal boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table pilot.memberships (
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'manager', 'member')),
  job_title text not null default '' check (char_length(job_title) <= 80),
  joined_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index memberships_user on pilot.memberships (user_id);
-- Une seule organisation personnelle par compte.
create unique index organizations_personal on pilot.organizations (created_by) where personal;

create table pilot.teams (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

create table pilot.team_members (
  team_id uuid not null references pilot.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (team_id, user_id)
);

create table pilot.org_invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  role text not null check (role in ('admin', 'manager', 'member')),
  token_hash bytea not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  revoked_at timestamptz
);
create index org_invitations_org on pilot.org_invitations (org_id, created_at desc);

-- ── 3. Journal d'audit, notifications, événements ────────────────────────
create table pilot.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  app text not null check (char_length(app) <= 20),
  action text not null check (char_length(action) <= 60),
  entity text not null default '' check (char_length(entity) <= 40),
  entity_id text not null default '' check (char_length(entity_id) <= 80),
  details jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index audit_log_org on pilot.audit_log (org_id, at desc);

create table pilot.notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  app text not null check (char_length(app) <= 20),
  kind text not null check (char_length(kind) <= 60),
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 1000),
  link text not null default '' check (char_length(link) <= 300 and (link = '' or link ~ '^/[A-Za-z0-9/_?=&.-]*$')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user on pilot.notifications (user_id, created_at desc);

-- Faits métier publiés par les apps (« quote.accepted », « stock.low »…), que
-- Ra Flow lit pour déclencher les automatisations.
create table pilot.events (
  id bigint generated always as identity primary key,
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  app text not null check (char_length(app) <= 20),
  kind text not null check (kind ~ '^[a-z_]+\.[a-z_]+$' and char_length(kind) <= 60),
  entity_id text not null default '' check (char_length(entity_id) <= 80),
  payload jsonb not null default '{}'::jsonb,
  actor uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index events_org on pilot.events (org_id, created_at desc);

-- ── 4. Aides internes (jamais appelables directement) ────────────────────
create function pilot.role_rank(p_role text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_role when 'owner' then 4 when 'admin' then 3 when 'manager' then 2
                     when 'member' then 1 else 0 end;
$$;

-- Rôle de la personne connectée dans une organisation (null si non membre).
create function pilot.org_role(p_org uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from pilot.memberships m
   where m.org_id = p_org and m.user_id = (select auth.uid());
$$;

-- Vrai si la personne connectée a au moins ce rôle (pour la RLS des apps).
create function pilot.has_role(p_org uuid, p_min text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(pilot.role_rank(pilot.org_role(p_org)) >= pilot.role_rank(p_min), false);
$$;

-- Lève « forbidden » si la personne connectée n'a pas ce rôle.
create function pilot.require_role(p_org uuid, p_min text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not pilot.has_role(p_org, p_min) then
    raise exception 'forbidden';
  end if;
end;
$$;

-- Vrai si la personne connectée est membre de l'organisation (pour la RLS).
create function pilot.is_member(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from pilot.memberships
                  where org_id = p_org and user_id = (select auth.uid()));
$$;

-- Vrai si un utilisateur donné est membre (interne : jamais ouvert).
create function pilot.is_member_of(p_org uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from pilot.memberships where org_id = p_org and user_id = p_user);
$$;

create function pilot.audit(
  p_org uuid, p_app text, p_action text, p_entity text default '', p_entity_id text default '',
  p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into pilot.audit_log (org_id, user_id, app, action, entity, entity_id, details)
  values (p_org, (select auth.uid()), p_app, p_action, p_entity, p_entity_id, coalesce(p_details, '{}'));
$$;

create function pilot.notify(
  p_org uuid, p_user uuid, p_app text, p_kind text, p_title text,
  p_body text default '', p_link text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null or not pilot.is_member_of(p_org, p_user) then
    return;
  end if;
  insert into pilot.notifications (org_id, user_id, app, kind, title, body, link)
  values (p_org, p_user, p_app, p_kind, left(p_title, 200), left(coalesce(p_body, ''), 1000),
          coalesce(p_link, ''));
end;
$$;

-- Prévient tous les membres d'au moins ce rôle (sauf l'auteur de l'action).
create function pilot.notify_role(
  p_org uuid, p_min text, p_app text, p_kind text, p_title text,
  p_body text default '', p_link text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in select m.user_id from pilot.memberships m
            where m.org_id = p_org and pilot.role_rank(m.role) >= pilot.role_rank(p_min)
              and m.user_id is distinct from (select auth.uid())
  loop
    perform pilot.notify(p_org, r.user_id, p_app, p_kind, p_title, p_body, p_link);
  end loop;
end;
$$;

create function pilot.emit(
  p_org uuid, p_app text, p_kind text, p_entity_id text default '', p_payload jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into pilot.events (org_id, app, kind, entity_id, payload, actor)
  values (p_org, p_app, p_kind, coalesce(p_entity_id, ''), coalesce(p_payload, '{}'), (select auth.uid()));
$$;

-- Nom affiché d'un compte (pseudo commun, sinon le début de l'e-mail).
create function pilot.user_label(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(p.display_name), ''), split_part(u.email, '@', 1), '?')
    from auth.users u left join pilot.profiles p on p.id = u.id
   where u.id = p_user;
$$;

-- ── 5. Lecture : chacun ne voit que ses organisations ────────────────────
create policy "organizations: membres" on pilot.organizations
  for select to authenticated using (pilot.is_member(id));
create policy "memberships: membres de la même organisation" on pilot.memberships
  for select to authenticated using (pilot.is_member(org_id));
create policy "teams: membres" on pilot.teams
  for select to authenticated using (pilot.is_member(org_id));
create policy "team_members: membres" on pilot.team_members
  for select to authenticated using (exists (
    select 1 from pilot.teams t where t.id = team_id and pilot.is_member(t.org_id)));
create policy "org_invitations: admins" on pilot.org_invitations
  for select to authenticated using (pilot.has_role(org_id, 'admin'));
create policy "audit_log: admins" on pilot.audit_log
  for select to authenticated using (pilot.has_role(org_id, 'admin'));
create policy "notifications: les siennes" on pilot.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "events: admins" on pilot.events
  for select to authenticated using (pilot.has_role(org_id, 'admin'));
revoke insert, update, delete, truncate on
  pilot.organizations, pilot.memberships, pilot.teams, pilot.team_members,
  pilot.org_invitations, pilot.audit_log, pilot.notifications, pilot.events
  from anon, authenticated;

-- Le journal d'audit et les événements ne se modifient jamais.
create function pilot.append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'append_only';
end;
$$;
create trigger audit_log_append_only before update or delete on pilot.audit_log
  for each row when (pg_trigger_depth() = 0 and current_setting('ra.cascade', true) is distinct from 'on')
  execute function pilot.append_only();

-- ── 6. Actions : organisations ───────────────────────────────────────────
-- Organisation personnelle (créée au premier appel) : chaque compte en a une.
create function pilot.ensure_personal_org()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_org uuid;
begin
  if v_user is null then raise exception 'forbidden'; end if;
  select id into v_org from pilot.organizations where created_by = v_user and personal;
  if v_org is null then
    insert into pilot.organizations (name, personal, created_by)
    values (left(coalesce(pilot.user_label(v_user), 'Mon entreprise'), 70) || ' · perso', true, v_user)
    on conflict do nothing
    returning id into v_org;
    if v_org is null then
      select id into v_org from pilot.organizations where created_by = v_user and personal;
    else
      insert into pilot.memberships (org_id, user_id, role) values (v_org, v_user, 'owner');
      perform pilot.audit(v_org, 'pilot', 'org.create', 'organization', v_org::text);
    end if;
  end if;
  return v_org;
end;
$$;

create function pilot.create_org(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_org uuid;
begin
  if v_user is null then raise exception 'forbidden'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 80 then
    raise exception 'invalid_name';
  end if;
  if (select count(*) from pilot.memberships where user_id = v_user and role = 'owner') >= 20 then
    raise exception 'too_many_orgs';
  end if;
  insert into pilot.organizations (name, created_by) values (btrim(p_name), v_user)
  returning id into v_org;
  insert into pilot.memberships (org_id, user_id, role) values (v_org, v_user, 'owner');
  perform pilot.audit(v_org, 'pilot', 'org.create', 'organization', v_org::text);
  return v_org;
end;
$$;

create function pilot.rename_org(p_org uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'admin');
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 80 then
    raise exception 'invalid_name';
  end if;
  update pilot.organizations set name = btrim(p_name) where id = p_org;
  perform pilot.audit(p_org, 'pilot', 'org.rename', 'organization', p_org::text,
                      jsonb_build_object('name', btrim(p_name)));
end;
$$;

-- Organisations de la personne connectée, avec son rôle.
create function pilot.my_orgs()
returns table (id uuid, name text, role text, personal boolean, member_count int)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.name, m.role, o.personal,
         (select count(*)::int from pilot.memberships x where x.org_id = o.id)
    from pilot.memberships m join pilot.organizations o on o.id = m.org_id
   where m.user_id = (select auth.uid())
   order by o.personal desc, o.name;
$$;

-- Membres d'une organisation (l'e-mail seulement pour les admins).
create function pilot.org_members(p_org uuid)
returns table (user_id uuid, label text, email text, role text, job_title text,
               team_ids uuid[], joined_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return query
  select m.user_id, pilot.user_label(m.user_id),
         case when pilot.has_role(p_org, 'admin') or m.user_id = (select auth.uid())
              then u.email::text else '' end,
         m.role, m.job_title,
         coalesce((select array_agg(tm.team_id order by tm.team_id) from pilot.team_members tm
                     join pilot.teams t on t.id = tm.team_id
                    where t.org_id = p_org and tm.user_id = m.user_id), '{}'),
         m.joined_at
    from pilot.memberships m join auth.users u on u.id = m.user_id
   where m.org_id = p_org
   order by pilot.user_label(m.user_id);
end;
$$;

create function pilot.set_member(p_org uuid, p_user uuid, p_role text, p_job_title text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  perform pilot.require_role(p_org, 'admin');
  if p_role not in ('owner', 'admin', 'manager', 'member') then raise exception 'invalid_role'; end if;
  if char_length(coalesce(p_job_title, '')) > 80 then raise exception 'invalid_title'; end if;
  select role into v_old from pilot.memberships where org_id = p_org and user_id = p_user for update;
  if v_old is null then raise exception 'not_found'; end if;
  -- Seul un owner nomme ou retire un owner.
  if (p_role = 'owner' or v_old = 'owner') and not pilot.has_role(p_org, 'owner') then
    raise exception 'forbidden';
  end if;
  if v_old = 'owner' and p_role <> 'owner' and
     (select count(*) from pilot.memberships where org_id = p_org and role = 'owner') <= 1 then
    raise exception 'last_owner';
  end if;
  update pilot.memberships set role = p_role, job_title = btrim(coalesce(p_job_title, ''))
   where org_id = p_org and user_id = p_user;
  perform pilot.audit(p_org, 'pilot', 'member.update', 'user', p_user::text,
                      jsonb_build_object('role', p_role, 'old_role', v_old));
end;
$$;

-- Retire un membre (un admin), ou quitter soi-même l'organisation.
create function pilot.remove_member(p_org uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  if p_user is distinct from (select auth.uid()) then
    perform pilot.require_role(p_org, 'admin');
  end if;
  select role into v_role from pilot.memberships where org_id = p_org and user_id = p_user for update;
  if v_role is null then raise exception 'not_found'; end if;
  if v_role = 'owner' then
    if p_user is distinct from (select auth.uid()) and not pilot.has_role(p_org, 'owner') then
      raise exception 'forbidden';
    end if;
    if (select count(*) from pilot.memberships where org_id = p_org and role = 'owner') <= 1 then
      raise exception 'last_owner';
    end if;
  end if;
  delete from pilot.team_members tm using pilot.teams t
   where t.id = tm.team_id and t.org_id = p_org and tm.user_id = p_user;
  delete from pilot.memberships where org_id = p_org and user_id = p_user;
  perform pilot.audit(p_org, 'pilot', 'member.remove', 'user', p_user::text);
end;
$$;

-- ── 7. Actions : invitations ─────────────────────────────────────────────
-- Renvoie le jeton (à partager en lien) ; seul son empreinte est gardée.
create function pilot.invite_to_org(p_org uuid, p_email text, p_role text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  perform pilot.require_role(p_org, 'admin');
  if p_role not in ('admin', 'manager', 'member') then raise exception 'invalid_role'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then
    raise exception 'invalid_email';
  end if;
  if exists (select 1 from pilot.memberships m join auth.users u on u.id = m.user_id
              where m.org_id = p_org and lower(u.email) = v_email) then
    raise exception 'already_member';
  end if;
  if (select count(*) from pilot.org_invitations
       where org_id = p_org and accepted_at is null and revoked_at is null and expires_at > now()) >= 200 then
    raise exception 'too_many_invitations';
  end if;
  update pilot.org_invitations set revoked_at = now()
   where org_id = p_org and email = v_email and accepted_at is null and revoked_at is null;
  insert into pilot.org_invitations (org_id, email, role, token_hash, invited_by)
  values (p_org, v_email, p_role, extensions.digest(v_token, 'sha256'), (select auth.uid()));
  perform pilot.audit(p_org, 'pilot', 'invitation.create', 'invitation', v_email,
                      jsonb_build_object('role', p_role));
  return v_token;
end;
$$;

create function pilot.revoke_invitation(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select org_id into v_org from pilot.org_invitations where id = p_id;
  if v_org is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_org, 'admin');
  update pilot.org_invitations set revoked_at = now()
   where id = p_id and accepted_at is null and revoked_at is null;
  perform pilot.audit(v_org, 'pilot', 'invitation.revoke', 'invitation', p_id::text);
end;
$$;

create function pilot.org_invitations_list(p_org uuid)
returns table (id uuid, email text, role text, created_at timestamptz, expires_at timestamptz,
               status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'admin');
  return query
  select i.id, i.email, i.role, i.created_at, i.expires_at,
         case when i.accepted_at is not null then 'accepted'
              when i.revoked_at is not null then 'revoked'
              when i.expires_at <= now() then 'expired' else 'pending' end
    from pilot.org_invitations i where i.org_id = p_org
   order by i.created_at desc limit 200;
end;
$$;

-- Accepter : réservé au compte dont l'e-mail (confirmé) est celui invité.
create function pilot.accept_org_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_inv pilot.org_invitations;
  v_email text;
begin
  if v_user is null then raise exception 'forbidden'; end if;
  select * into v_inv from pilot.org_invitations
   where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256') for update;
  if v_inv.id is null or v_inv.revoked_at is not null or v_inv.accepted_at is not null
     or v_inv.expires_at <= now() then
    raise exception 'invalid_invitation';
  end if;
  select lower(email) into v_email from auth.users where id = v_user and email_confirmed_at is not null;
  if v_email is distinct from v_inv.email then raise exception 'wrong_account'; end if;
  insert into pilot.memberships (org_id, user_id, role) values (v_inv.org_id, v_user, v_inv.role)
  on conflict do nothing;
  update pilot.org_invitations set accepted_at = now() where id = v_inv.id;
  perform pilot.audit(v_inv.org_id, 'pilot', 'invitation.accept', 'user', v_user::text);
  return v_inv.org_id;
end;
$$;

-- ── 8. Actions : équipes ─────────────────────────────────────────────────
create function pilot.save_team(p_org uuid, p_id uuid, p_name text, p_members uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_user uuid;
begin
  perform pilot.require_role(p_org, 'manager');
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 80 then raise exception 'invalid_name'; end if;
  if coalesce(array_length(p_members, 1), 0) > 500 then raise exception 'too_many_members'; end if;
  foreach v_user in array coalesce(p_members, '{}') loop
    if not pilot.is_member_of(p_org, v_user) then raise exception 'not_member'; end if;
  end loop;
  begin
    if v_id is null then
      insert into pilot.teams (org_id, name) values (p_org, btrim(p_name)) returning id into v_id;
    else
      update pilot.teams set name = btrim(p_name) where id = v_id and org_id = p_org;
      if not found then raise exception 'not_found'; end if;
    end if;
  exception when unique_violation then
    raise exception 'duplicate_name';
  end;
  delete from pilot.team_members where team_id = v_id;
  insert into pilot.team_members (team_id, user_id)
  select v_id, x from unnest(coalesce(p_members, '{}')) x on conflict do nothing;
  perform pilot.audit(p_org, 'pilot', 'team.save', 'team', v_id::text,
                      jsonb_build_object('name', btrim(p_name)));
  return v_id;
end;
$$;

create function pilot.delete_team(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select org_id into v_org from pilot.teams where id = p_id;
  if v_org is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_org, 'manager');
  delete from pilot.teams where id = p_id;
  perform pilot.audit(v_org, 'pilot', 'team.delete', 'team', p_id::text);
end;
$$;

create function pilot.org_teams(p_org uuid)
returns table (id uuid, name text, member_ids uuid[])
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return query
  select t.id, t.name,
         coalesce((select array_agg(tm.user_id) from pilot.team_members tm where tm.team_id = t.id), '{}')
    from pilot.teams t where t.org_id = p_org order by t.name;
end;
$$;

-- ── 9. Actions : notifications et audit ──────────────────────────────────
create function pilot.my_notifications(p_limit int default 50)
returns table (id uuid, org_id uuid, app text, kind text, title text, body text, link text,
               created_at timestamptz, read_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.org_id, n.app, n.kind, n.title, n.body, n.link, n.created_at, n.read_at
    from pilot.notifications n where n.user_id = (select auth.uid())
   order by n.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

create function pilot.read_notifications(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update pilot.notifications set read_at = now()
   where user_id = (select auth.uid()) and read_at is null
     and (p_ids is null or id = any (p_ids));
$$;

create function pilot.org_audit(p_org uuid, p_app text default null, p_before bigint default null,
                                p_limit int default 50)
returns table (id bigint, at timestamptz, user_label text, app text, action text, entity text,
               entity_id text, details jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'admin');
  return query
  select a.id, a.at, coalesce(pilot.user_label(a.user_id), ''), a.app, a.action, a.entity,
         a.entity_id, a.details
    from pilot.audit_log a
   where a.org_id = p_org and (p_app is null or a.app = p_app)
     and (p_before is null or a.id < p_before)
   order by a.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

-- ── 10. Droits ───────────────────────────────────────────────────────────
revoke execute on function
  pilot.role_rank(text), pilot.org_role(uuid), pilot.has_role(uuid, text),
  pilot.require_role(uuid, text), pilot.is_member(uuid), pilot.is_member_of(uuid, uuid),
  pilot.audit(uuid, text, text, text, text, jsonb),
  pilot.notify(uuid, uuid, text, text, text, text, text),
  pilot.notify_role(uuid, text, text, text, text, text, text),
  pilot.emit(uuid, text, text, text, jsonb), pilot.user_label(uuid), pilot.append_only(),
  pilot.ensure_personal_org(), pilot.create_org(text), pilot.rename_org(uuid, text), pilot.my_orgs(),
  pilot.org_members(uuid), pilot.set_member(uuid, uuid, text, text), pilot.remove_member(uuid, uuid),
  pilot.invite_to_org(uuid, text, text), pilot.revoke_invitation(uuid),
  pilot.org_invitations_list(uuid), pilot.accept_org_invitation(text),
  pilot.save_team(uuid, uuid, text, uuid[]), pilot.delete_team(uuid), pilot.org_teams(uuid),
  pilot.my_notifications(int), pilot.read_notifications(uuid[]),
  pilot.org_audit(uuid, text, bigint, int)
from public, anon, authenticated;

-- has_role et is_member (la personne connectée seulement) servent aux règles
-- d'accès des apps.
grant execute on function
  pilot.has_role(uuid, text), pilot.is_member(uuid),
  pilot.ensure_personal_org(), pilot.create_org(text), pilot.rename_org(uuid, text), pilot.my_orgs(),
  pilot.org_members(uuid), pilot.set_member(uuid, uuid, text, text), pilot.remove_member(uuid, uuid),
  pilot.invite_to_org(uuid, text, text), pilot.revoke_invitation(uuid),
  pilot.org_invitations_list(uuid), pilot.accept_org_invitation(text),
  pilot.save_team(uuid, uuid, text, uuid[]), pilot.delete_team(uuid), pilot.org_teams(uuid),
  pilot.my_notifications(int), pilot.read_notifications(uuid[]),
  pilot.org_audit(uuid, text, bigint, int)
to authenticated;
