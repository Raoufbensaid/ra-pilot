-- Ra RH (transaction annulée) : confidentialité par rôle, contrats, congés
-- (jours ouvrés, chevauchement, validation, absences dans Ra Time),
-- entretiens, listes d'arrivée, isolation.
begin;

insert into auth.users (id, email, aud, role, email_confirmed_at)
values
  ('00000000-0000-4000-a000-00000000000a', 'a@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000b', 'b@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000c', 'c@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000d', 'd@test.local', 'authenticated', 'authenticated', now());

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
create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'échec : %', label; end if;
end $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon;

-- A admin (owner), C manager, B salarié ; D hors organisation.
select pg_temp.login('a');
set local role authenticated;
select set_config('t.org', pilot.create_org('Atelier')::text, true);
reset role;
insert into pilot.memberships (org_id, user_id, role) values
  (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'member'),
  (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000c', 'manager');

-- ── 1. Jours fériés et jours ouvrés ──
select pg_temp.check(rh.easter(2026) = date '2026-04-05', '1 : Pâques 2026');
select pg_temp.check(rh.working_days(date '2026-05-04', date '2026-05-08', false, false) = 4, '1 : 8 mai férié');
select pg_temp.check(rh.working_days(date '2026-06-01', date '2026-06-05', true, true) = 4, '1 : deux demi-journées');

-- ── 2. Dossier de B : l'admin crée, chacun voit selon son rôle ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.emp', rh.save_employee(current_setting('t.org')::uuid, null, jsonb_build_object(
  'user_id', '00000000-0000-4000-a000-00000000000b', 'first_name', 'Inès', 'last_name', 'Martin',
  'job_title', 'Technicienne', 'department', 'Atelier', 'birth_date', '1990-04-12',
  'address', '1 rue de Paris', 'manager_user_id', '00000000-0000-4000-a000-00000000000c',
  'hire_date', '2026-01-05', 'probation_end', '2026-03-05', 'status', 'active'))::text, true);
select pg_temp.expect_error(format('select rh.save_employee(%L, null, %L)', current_setting('t.org'),
  jsonb_build_object('user_id', '00000000-0000-4000-a000-00000000000b', 'first_name', 'X', 'last_name', 'Y')), 'already_linked');
select pg_temp.expect_error(format('select rh.save_employee(%L, null, %L)', current_setting('t.org'),
  jsonb_build_object('user_id', '00000000-0000-4000-a000-00000000000d', 'first_name', 'X', 'last_name', 'Y')), 'not_member');
select rh.save_contract(current_setting('t.emp')::uuid, null,
  '{"kind":"cdi","start_date":"2026-01-05","weekly_minutes":2100,"gross_monthly_cents":250000}');
select pg_temp.expect_error(format('select rh.save_contract(%L, null, ''{"kind":"cdd","start_date":"2026-01-05"}'')',
  current_setting('t.emp')), 'end_required');
select rh.save_balance(current_setting('t.emp')::uuid, 'paid', extract(year from current_date)::int, 25);
reset role;
-- Le manager voit l'identité professionnelle, pas l'adresse, ni les contrats.
select pg_temp.login('c');
set local role authenticated;
select pg_temp.check((rh.employee_get(current_setting('t.emp')::uuid) ->> 'job_title') = 'Technicienne', '2 : manager voit le poste');
select pg_temp.check((rh.employee_get(current_setting('t.emp')::uuid) ? 'address') = false, '2 : manager ne voit pas l''adresse');
select pg_temp.expect_error(format('select rh.contracts_of(%L)', current_setting('t.emp')), 'forbidden');
select pg_temp.expect_error(format('select rh.save_employee(%L, null, ''{"first_name":"X","last_name":"Y"}'')',
  current_setting('t.org')), 'forbidden');
reset role;
-- La salariée voit tout son dossier, salaire compris.
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check((rh.employee_get(current_setting('t.emp')::uuid) ->> 'address') = '1 rue de Paris', '2 : B voit son adresse');
select pg_temp.check((rh.contracts_of(current_setting('t.emp')::uuid) -> 0 ->> 'gross_monthly_cents')::int = 250000, '2 : B voit son contrat');
select pg_temp.check(jsonb_array_length(rh.employees_list(current_setting('t.org')::uuid)) = 1, '2 : B ne voit que son dossier');
select pg_temp.expect_error('select * from rh.employees', '42501');
reset role;

-- ── 3. Congés : demande, chevauchement, validation, absences dans Ra Time ──
select set_config('t.mon', (date_trunc('week', current_date + 14))::date::text, true);
select set_config('t.days', rh.working_days(current_setting('t.mon')::date, current_setting('t.mon')::date + 6, false, false)::text, true);
select pg_temp.login('b');
set local role authenticated;
select set_config('t.leave', rh.request_leave(current_setting('t.org')::uuid, null, jsonb_build_object(
  'kind', 'paid', 'start_date', current_setting('t.mon'), 'end_date', (current_setting('t.mon')::date + 6)::text,
  'half_end', false, 'reason', 'Vacances'))::text, true);
select pg_temp.check((select (x ->> 'days')::numeric from jsonb_array_elements(rh.leave_list(current_setting('t.org')::uuid, null)) x)
  = current_setting('t.days')::numeric, '3 : jours ouvrés comptés');
select pg_temp.expect_error(format('select rh.request_leave(%L, null, %L)', current_setting('t.org'), jsonb_build_object(
  'kind', 'rtt', 'start_date', (current_setting('t.mon')::date + 2)::text, 'end_date', (current_setting('t.mon')::date + 2)::text)), 'overlap');
select pg_temp.expect_error(format('select rh.decide_leave(%L, true, '''')', current_setting('t.leave')), 'forbidden');
reset role;
select pg_temp.login('c');
set local role authenticated;
select pg_temp.check((select count(*) from pilot.my_notifications() where kind = 'leave_requested') = 1, '3 : manager prévenu');
select pg_temp.expect_error(format('select rh.decide_leave(%L, false, '' '')', current_setting('t.leave')), 'comment_required');
select rh.decide_leave(current_setting('t.leave')::uuid, true, '');
reset role;
select pg_temp.check((select count(*) from timeclock.absences where source = 'rh' and source_id = current_setting('t.leave')::uuid)
  = current_setting('t.days')::numeric, '3 : absences créées dans Ra Time');
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check((select (x ->> 'taken')::numeric from jsonb_array_elements(rh.balances(current_setting('t.emp')::uuid,
  extract(year from current_setting('t.mon')::date)::int)) x where x ->> 'kind' = 'paid') > 0, '3 : congés pris décomptés');
-- Annulation d'un congé validé à venir : les absences disparaissent.
select rh.cancel_leave(current_setting('t.leave')::uuid);
reset role;
select pg_temp.check((select count(*) from timeclock.absences where source_id = current_setting('t.leave')::uuid) = 0,
  '3 : absences retirées');

-- ── 4. Entretiens : salarié et RH les voient, pas un autre manager ──
select pg_temp.login('a');
set local role authenticated;
select rh.save_review(current_setting('t.emp')::uuid, null, jsonb_build_object('kind', 'annual',
  'scheduled_on', current_date + 10, 'reviewer_user_id', '00000000-0000-4000-a000-00000000000a', 'summary', 'Confidentiel'));
select pg_temp.check(jsonb_array_length(rh.history(current_setting('t.emp')::uuid)) >= 3, '4 : historique tenu');
reset role;
select pg_temp.login('c');
set local role authenticated;
select pg_temp.check(jsonb_array_length(rh.reviews_of(current_setting('t.emp')::uuid)) = 0, '4 : autre manager ne voit pas l''entretien');
select pg_temp.check(jsonb_array_length(rh.tasks_of(current_setting('t.emp')::uuid, 'onboarding')) = 6, '4 : liste d''arrivée créée');
select pg_temp.expect_error(format('select rh.history(%L)', current_setting('t.emp')), 'forbidden');
reset role;
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check((rh.reviews_of(current_setting('t.emp')::uuid) -> 0 ->> 'summary') = 'Confidentiel', '4 : B voit son entretien');
reset role;

-- ── 5. Isolation ──
select pg_temp.login('d');
set local role authenticated;
select pg_temp.expect_error(format('select rh.employee_get(%L)', current_setting('t.emp')), 'not_found');
select pg_temp.expect_error(format('select rh.employees_list(%L)', current_setting('t.org')), 'forbidden');
select pg_temp.expect_error(format('select rh.dashboard(%L)', current_setting('t.org')), 'forbidden');
reset role;

select 'rh : tous les tests passent' as resultat;
rollback;
