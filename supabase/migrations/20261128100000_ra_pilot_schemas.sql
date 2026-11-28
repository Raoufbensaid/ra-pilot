-- Ra Pilot : un espace par app dans la même base.
--
-- - pilot  : le compte commun (profils, catalogue des apps, activations).
-- - budget : tout Ra Budget, déplacé sans copie (ALTER … SET SCHEMA : les
--   données, règles d'accès, déclencheurs, droits et le temps réel suivent).
-- - crm, devis, sign : vides, pour les apps à venir.
-- Une app n'accède à une autre que par des passerelles nommées ; la première
-- est budget.pilot_summary(), lue par le tableau de bord Ra Pilot.

-- ── 1. Espaces et droits par défaut ──────────────────────────────────────
create schema pilot;
create schema budget;
create schema crm;
create schema devis;
create schema sign;

grant usage on schema pilot, budget, crm, devis, sign to anon, authenticated, service_role;

-- Comme pour public : tables et séquences accessibles, protégées par la RLS
-- (activée d'office, voir rls_auto_enable plus bas).
alter default privileges in schema pilot, budget, crm, devis, sign
  grant all on tables to anon, authenticated, service_role;
alter default privileges in schema pilot, budget, crm, devis, sign
  grant all on sequences to anon, authenticated, service_role;
-- Fonctions : fermées par défaut, chaque migration ouvre explicitement les siennes.
-- PostgreSQL ouvre toute nouvelle fonction à tous (PUBLIC) ; ce réglage ne se
-- retire que globalement, pas espace par espace. public garde ses propres
-- ouvertures à anon et authenticated, réglées par Supabase.
alter default privileges revoke execute on functions from public;
alter default privileges in schema pilot, budget, crm, devis, sign
  grant execute on functions to service_role;

-- La RLS s'active d'office sur toute nouvelle table, dans tous les espaces.
do $$
declare
  v_def text := pg_get_functiondef('public.rls_auto_enable()'::regprocedure);
  v_new text := replace(v_def, 'IN (''public'')',
                        'IN (''public'', ''pilot'', ''budget'', ''crm'', ''devis'', ''sign'')');
begin
  if v_new = v_def then
    raise exception 'rls_auto_enable : liste des espaces introuvable';
  end if;
  execute v_new;
end $$;

-- ── 2. Déplacement ───────────────────────────────────────────────────────
alter table public.profiles set schema pilot;
alter function public.handle_new_user() set schema pilot;
alter function public.set_display_name(text) set schema pilot;

do $$
declare
  r record;
begin
  -- Les séquences liées aux colonnes suivent leur table.
  for r in
    select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  loop
    execute format('alter table public.%I set schema budget', r.relname);
  end loop;
  for r in
    select p.oid::regprocedure as sig from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname <> 'rls_auto_enable'
       and not exists (select 1 from pg_depend d
                        where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('alter function %s set schema budget', r.sig);
  end loop;
end $$;

-- ── 3. Réécriture des corps de fonctions (public. → pilot. ou budget.) ───
set local check_function_bodies = off;
do $$
declare
  v_pilot text := 'profiles|handle_new_user|set_display_name';
  v_budget text;
  r record;
  v_def text;
  v_new text;
begin
  select string_agg(n, '|') into v_budget from (
    select c.relname::text as n from pg_class c
     where c.relnamespace = 'budget'::regnamespace and c.relkind in ('r', 'S')
    union
    select p.proname::text from pg_proc p where p.pronamespace = 'budget'::regnamespace
  ) x;
  for r in
    select p.oid from pg_proc p
     where p.pronamespace in ('pilot'::regnamespace, 'budget'::regnamespace)
  loop
    v_def := pg_get_functiondef(r.oid);
    v_new := regexp_replace(v_def, '\mpublic\.(' || v_pilot || ')\M', 'pilot.\1', 'g');
    v_new := regexp_replace(v_new, '\mpublic\.(' || v_budget || ')\M', 'budget.\1', 'g');
    if v_new <> v_def then
      execute v_new;
    end if;
  end loop;
end $$;

-- ── 4. Profils communs ───────────────────────────────────────────────────
-- Le budget mensuel appartient à Ra Budget : il passe dans budget.settings.
create table budget.settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  monthly_budget_cents integer
    check (monthly_budget_cents is null or monthly_budget_cents between 1 and 1000000000),
  updated_at timestamptz not null default now()
);
alter table budget.settings enable row level security;
create policy "settings: lecture de ses réglages" on budget.settings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "settings: création de ses réglages" on budget.settings
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "settings: modification de ses réglages" on budget.settings
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on budget.settings from anon;
create trigger settings_updated_at before update on budget.settings
  for each row execute function budget.set_updated_at();

insert into budget.settings (user_id, monthly_budget_cents)
select id, monthly_budget_cents from pilot.profiles where monthly_budget_cents is not null;
alter table pilot.profiles drop column monthly_budget_cents;

-- Le profil commun a sa propre fonction de date de mise à jour.
create function pilot.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger profiles_updated_at on pilot.profiles;
create trigger profiles_updated_at before update on pilot.profiles
  for each row execute function pilot.set_updated_at();

-- ── 5. Catalogue des apps et activations ─────────────────────────────────
create table pilot.apps (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,30}$'),
  name text not null check (char_length(name) between 1 and 60)
);
alter table pilot.apps enable row level security;
create policy "apps: catalogue lisible par les comptes" on pilot.apps
  for select to authenticated using (true);
revoke insert, update, delete, truncate on pilot.apps from anon, authenticated;
insert into pilot.apps (id, name) values
  ('pilot', 'Ra Pilot'), ('budget', 'Ra Budget'), ('devis', 'Ra Devis'),
  ('sign', 'Ra Sign'), ('crm', 'Ra CRM');

create table pilot.user_apps (
  user_id uuid not null references auth.users (id) on delete cascade,
  app_id text not null references pilot.apps (id),
  activated_at timestamptz not null default now(),
  primary key (user_id, app_id)
);
alter table pilot.user_apps enable row level security;
create policy "user_apps: lecture de ses activations" on pilot.user_apps
  for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete, truncate on pilot.user_apps from anon, authenticated;

-- Les comptes existants utilisaient déjà Ra Budget.
insert into pilot.user_apps (user_id, app_id)
select id, 'budget' from pilot.profiles;

create function pilot.activate_app(p_app text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'forbidden';
  end if;
  if not exists (select 1 from pilot.apps where id = p_app) then
    raise exception 'unknown_app';
  end if;
  insert into pilot.user_apps (user_id, app_id) values (v_user, p_app)
  on conflict do nothing;
end;
$$;

create function pilot.my_apps()
returns table (app_id text, activated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select u.app_id, u.activated_at from pilot.user_apps u
   where u.user_id = (select auth.uid())
   order by u.activated_at;
$$;

-- ── 6. Passerelle Ra Budget → tableau de bord Ra Pilot ───────────────────
-- Seulement des totaux du compte connecté, jamais le détail des dépenses.
create function budget.pilot_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_from date := date_trunc('month', current_date)::date;
  v_to date := (date_trunc('month', current_date) + interval '1 month - 1 day')::date;
  v_personal bigint;
  v_team bigint;
begin
  if v_user is null then
    raise exception 'forbidden';
  end if;
  select coalesce(sum(coalesce(p.total_paid_cents,
           (select sum(i.total_price_cents) from budget.purchase_items i where i.purchase_id = p.id),
           0)), 0)
    into v_personal
    from budget.purchases p
   where p.user_id = v_user and p.purchased_on between v_from and v_to;
  select coalesce(sum(s.share_cents), 0) into v_team
    from budget.my_team_shares(v_from, v_to) s;
  return jsonb_build_object(
    'month_cents', v_personal + v_team,
    'pending_teams', (
      select count(*) from budget.team_invitations i
       where i.email = budget.my_confirmed_email()
         and i.accepted_at is null and i.declined_at is null and i.cancelled_at is null),
    'actions_waiting', (
      select count(*) from budget.notifications n
       where n.user_id = v_user and n.read_at is null)
  );
end;
$$;

revoke execute on function
  pilot.activate_app(text),
  pilot.my_apps(),
  pilot.set_updated_at(),
  budget.pilot_summary()
from public, anon;
grant execute on function
  pilot.activate_app(text),
  pilot.my_apps(),
  budget.pilot_summary()
to authenticated;

-- ── 7. Contrôles ─────────────────────────────────────────────────────────
do $$
declare
  v text;
begin
  -- public ne garde que l'aide de Supabase pour la RLS.
  select string_agg(x, ', ') into v from (
    select c.relname::text as x from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'S')
    union all
    select p.proname::text from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname <> 'rls_auto_enable'
  ) y;
  if v is not null then
    raise exception 'objets restés dans public : %', v;
  end if;
  -- Plus aucune fonction ne cite un objet déplacé sous son ancien nom.
  select string_agg(p.oid::regprocedure::text, ', ') into v from pg_proc p
   where p.pronamespace in ('pilot'::regnamespace, 'budget'::regnamespace)
     and pg_get_functiondef(p.oid) ~ '\mpublic\.[a-z_]';
  if v is not null then
    raise exception 'fonctions citant encore public. : %', v;
  end if;
end $$;
