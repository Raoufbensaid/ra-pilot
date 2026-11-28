-- Test de l'espace pilot (compte commun) et de la passerelle budget.pilot_summary
-- (transaction annulée).
-- Lancer : pnpm exec supabase db query --remote --yes -f supabase/tests/pilot/pilot.sql
begin;

insert into auth.users (id, email, aud, role, email_confirmed_at)
values
  ('00000000-0000-4000-a000-00000000000a', 'a@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000b', 'b@test.local', 'authenticated', 'authenticated', now());

create function pg_temp.expect_error(stmt text, code text) returns void
language plpgsql as $$
begin
  execute stmt;
  raise exception 'attendu : erreur %, obtenu : succès (%)', code, stmt;
exception when others then
  if sqlerrm <> code and sqlstate <> code then
    raise exception 'attendu : erreur %, obtenu : % (%)', code, sqlerrm, stmt;
  end if;
end $$;
grant execute on function pg_temp.expect_error(text, text) to authenticated, anon;

create function pg_temp.login(p_letter text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"00000000-0000-4000-a000-00000000000%s","role":"authenticated"}', p_letter), true);
$$;

-- ── 1. L'inscription crée le profil commun ──
do $$ begin
  if (select count(*) from pilot.profiles where id in (
        '00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b')) <> 2 then
    raise exception '1 : deux profils pilot attendus';
  end if;
end $$;

-- ── 2. activate_app : idempotente, refuse une app inconnue ──
select pg_temp.login('a');
set local role authenticated;
select pilot.activate_app('budget');
select pilot.activate_app('budget');
select pg_temp.expect_error('select pilot.activate_app(''inconnue'')', 'unknown_app');
do $$ begin
  if (select count(*) from pilot.my_apps()) <> 1
     or (select app_id from pilot.my_apps()) <> 'budget' then
    raise exception '2 : une seule activation (budget) attendue';
  end if;
end $$;
reset role;

-- ── 3. my_apps ne montre que ses propres activations ──
select pg_temp.login('b');
set local role authenticated;
do $$ begin
  if (select count(*) from pilot.my_apps()) <> 0 then raise exception '3 : rien pour B'; end if;
  if (select count(*) from pilot.user_apps) <> 0 then raise exception '3 : B ne lit pas user_apps de A'; end if;
  if (select count(*) from pilot.profiles) <> 1 then raise exception '3 : B ne lit que son profil'; end if;
end $$;
select pg_temp.expect_error(
  'insert into pilot.user_apps (user_id, app_id) values (''00000000-0000-4000-a000-00000000000b'', ''crm'')',
  '42501');
reset role;

-- ── 4. pilot_summary : dépenses du mois, Teams en attente, actions ──
insert into budget.purchases (user_id, source, purchased_on, total_paid_cents) values
  ('00000000-0000-4000-a000-00000000000a', 'text', current_date, 1234),
  ('00000000-0000-4000-a000-00000000000a', 'text', (date_trunc('month', current_date) - interval '1 day')::date, 999),
  ('00000000-0000-4000-a000-00000000000b', 'text', current_date, 500);
select pg_temp.login('a');
set local role authenticated;
select set_config('t.team', budget.create_team('Voyage', '✈️')::text, true);
select budget.invite_member(current_setting('t.team')::uuid, 'b@test.local');
do $$ declare s jsonb := budget.pilot_summary(); begin
  if (s ->> 'month_cents')::bigint <> 1234 then raise exception '4 : 12,34 € ce mois pour A, obtenu %', s; end if;
  if (s ->> 'pending_teams')::int <> 0 then raise exception '4 : aucune invitation pour A, obtenu %', s; end if;
end $$;
reset role;
select pg_temp.login('b');
set local role authenticated;
do $$ declare s jsonb := budget.pilot_summary(); begin
  if (s ->> 'month_cents')::bigint <> 500 then raise exception '4 : 5 € pour B, obtenu %', s; end if;
  if (s ->> 'pending_teams')::int <> 1 then raise exception '4 : une invitation pour B, obtenu %', s; end if;
  if (s ->> 'actions_waiting') is null then raise exception '4 : actions_waiting attendu, obtenu %', s; end if;
end $$;
reset role;

-- ── 5. Budget mensuel dans budget.settings, chacun le sien ──
select pg_temp.login('a');
set local role authenticated;
insert into budget.settings (user_id, monthly_budget_cents)
values ('00000000-0000-4000-a000-00000000000a', 60000);
reset role;
select pg_temp.login('b');
set local role authenticated;
do $$ begin
  if (select count(*) from budget.settings) <> 0 then raise exception '5 : B ne voit pas le budget de A'; end if;
end $$;
select pg_temp.expect_error(
  'insert into budget.settings (user_id, monthly_budget_cents) values (''00000000-0000-4000-a000-00000000000a'', 1)',
  '42501');
reset role;

-- ── 6. Sans compte : rien de lisible, rien d'appelable ──
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select pg_temp.expect_error('select budget.pilot_summary()', '42501');
select pg_temp.expect_error('select * from pilot.my_apps()', '42501');
select pg_temp.expect_error('select pilot.activate_app(''budget'')', '42501');
do $$ begin
  if (select count(*) from pilot.profiles) <> 0 then raise exception '6 : anon ne lit aucun profil'; end if;
end $$;
reset role;

select 'pilot : tous les tests passent' as resultat;
rollback;
