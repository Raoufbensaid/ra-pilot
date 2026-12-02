-- Ra Time (transaction annulée) : séquence des pointages, calculs, isolation,
-- feuilles de temps et validation, horaires, absences, réglages.
-- Lancer (avec les migrations du socle et de Ra Time) : voir docs/ecosysteme/avancement.md
begin;

insert into auth.users (id, email, aud, role, email_confirmed_at)
values
  ('00000000-0000-4000-a000-00000000000a', 'a@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000b', 'b@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000c', 'c@test.local', 'authenticated', 'authenticated', now());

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

-- A crée l'organisation ; B y est member, C n'y est pas.
select pg_temp.login('a');
set local role authenticated;
select set_config('t.org', pilot.create_org('Atelier')::text, true);
reset role;
insert into pilot.memberships (org_id, user_id, role)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'member');
-- Semaine passée (lundi) et un jour de référence.
select set_config('t.week', (date_trunc('week', current_date - 7))::date::text, true);
-- Horaires de B le lundi : 8 h – 17 h, 60 min de pause.
insert into timeclock.schedules (org_id, user_id, weekday, start_time, end_time, break_min)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 1, '08:00', '17:00', 60);
-- Pointages de B le lundi de la semaine passée (heure de Paris).
insert into timeclock.punches (org_id, user_id, kind, at)
select current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', k,
       (current_setting('t.week')::date + t) at time zone 'Europe/Paris'
  from (values ('in', time '08:10'), ('break_start', time '12:00'), ('break_end', time '12:45'),
               ('out', time '17:10')) v(k, t);

-- ── 1. Calcul d'une journée ──
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check((select worked_min from timeclock.days(current_setting('t.org')::uuid,
  '00000000-0000-4000-a000-00000000000b', current_setting('t.week')::date, current_setting('t.week')::date)) = 495,
  '1 : 8 h 15 travaillées');
select pg_temp.check((select break_min from timeclock.days(current_setting('t.org')::uuid,
  '00000000-0000-4000-a000-00000000000b', current_setting('t.week')::date, current_setting('t.week')::date)) = 45,
  '1 : 45 min de pause');
select pg_temp.check((select scheduled_min from timeclock.days(current_setting('t.org')::uuid,
  '00000000-0000-4000-a000-00000000000b', current_setting('t.week')::date, current_setting('t.week')::date)) = 480,
  '1 : 8 h prévues');
select pg_temp.check((select late_min from timeclock.days(current_setting('t.org')::uuid,
  '00000000-0000-4000-a000-00000000000b', current_setting('t.week')::date, current_setting('t.week')::date)) = 5,
  '1 : 5 min de retard (tolérance 5)');
select pg_temp.expect_error(format('select * from timeclock.days(%L, ''00000000-0000-4000-a000-00000000000b'', %L, %L)',
  current_setting('t.org'), current_setting('t.week'), (current_setting('t.week')::date + 200)::text), 'invalid_period');

-- ── 2. Séquence des pointages, doublons ──
select pg_temp.expect_error(format('select timeclock.punch(%L, ''break_end'')', current_setting('t.org')), 'invalid_sequence');
select pg_temp.expect_error(format('select timeclock.punch(%L, ''out'')', current_setting('t.org')), 'invalid_sequence');
select timeclock.punch(current_setting('t.org')::uuid, 'in');
select pg_temp.expect_error(format('select timeclock.punch(%L, ''out'')', current_setting('t.org')), 'too_soon');
select pg_temp.check((timeclock.my_state(current_setting('t.org')::uuid) ->> 'state') = 'working', '2 : B au travail');
select pg_temp.expect_error(format('select timeclock.punch(%L, ''nap'')', current_setting('t.org')), 'invalid_kind');

-- ── 3. Isolation : B ne voit que lui, C rien ──
select pg_temp.expect_error(format('select * from timeclock.days(%L, ''00000000-0000-4000-a000-00000000000a'', current_date, current_date)',
  current_setting('t.org')), 'forbidden');
select pg_temp.check((select count(*) from timeclock.week(current_setting('t.org')::uuid, current_setting('t.week')::date)) = 1,
  '3 : B ne voit que sa ligne');
select pg_temp.expect_error(format('select timeclock.add_punch(%L, ''00000000-0000-4000-a000-00000000000b'', ''in'', now(), ''x'')',
  current_setting('t.org')), 'forbidden');
select pg_temp.expect_error(format('select * from timeclock.pending_timesheets(%L)', current_setting('t.org')), 'forbidden');
reset role;
select pg_temp.login('c');
set local role authenticated;
select pg_temp.expect_error(format('select timeclock.my_state(%L)', current_setting('t.org')), 'forbidden');
select pg_temp.check((select count(*) from timeclock.punches) = 0, '3 : C ne lit aucun pointage');
reset role;

-- ── 4. Heures supplémentaires : 35 h puis palier à 43 h ──
select pg_temp.check((select tier1_min from timeclock.overtime(timeclock.cfg(current_setting('t.org')::uuid), 2700)) = 480,
  '4 : 8 h au premier taux');
select pg_temp.check((select tier2_min from timeclock.overtime(timeclock.cfg(current_setting('t.org')::uuid), 2700)) = 120,
  '4 : 2 h au second taux');
select pg_temp.check((select tier1_min + tier2_min from timeclock.overtime(timeclock.cfg(current_setting('t.org')::uuid), 2000)) = 0,
  '4 : rien sous 35 h');

-- ── 5. Feuille de temps : envoi, validation, verrou ──
select pg_temp.login('b');
set local role authenticated;
select set_config('t.sheet', timeclock.submit_week(current_setting('t.org')::uuid, current_setting('t.week')::date)::text, true);
select pg_temp.expect_error(format('select timeclock.submit_week(%L, %L)', current_setting('t.org'),
  (current_setting('t.week')::date + 1)::text), 'invalid_period');
select pg_temp.expect_error(format('select timeclock.decide_week(%L, true, '''')', current_setting('t.sheet')), 'forbidden');
reset role;
select pg_temp.login('a');
set local role authenticated;
select pg_temp.check((select count(*) from timeclock.pending_timesheets(current_setting('t.org')::uuid)) = 1, '5 : une semaine à valider');
select pg_temp.check((select count(*) from pilot.my_notifications() where kind = 'timesheet_submitted') = 1,
  '5 : A prévenu');
select pg_temp.expect_error(format('select timeclock.decide_week(%L, false, '' '')', current_setting('t.sheet')), 'comment_required');
select timeclock.decide_week(current_setting('t.sheet')::uuid, true, 'OK');
select pg_temp.expect_error(format('select timeclock.decide_week(%L, true, '''')', current_setting('t.sheet')), 'invalid_state');
select pg_temp.expect_error(format('select timeclock.add_punch(%L, ''00000000-0000-4000-a000-00000000000b'', ''in'', %L, ''oubli'')',
  current_setting('t.org'), ((current_setting('t.week')::date + 2) + time '09:00') at time zone 'Europe/Paris'), 'week_locked');
-- Correction hors semaine validée : note obligatoire, séquence vérifiée.
select pg_temp.expect_error(format('select timeclock.add_punch(%L, ''00000000-0000-4000-a000-00000000000b'', ''in'', now() - interval ''2 days'', '' '')',
  current_setting('t.org')), 'note_required');
reset role;
select pg_temp.check((select count(*) from pilot.events where kind = 'time.week_approved') = 1, '5 : événement publié');
select pg_temp.check((select count(*) from pilot.audit_log where app = 'time' and action = 'timesheet.approve') = 1,
  '5 : validation journalisée');
select pg_temp.login('b');
set local role authenticated;
select pg_temp.expect_error(format('select timeclock.submit_week(%L, %L)', current_setting('t.org'), current_setting('t.week')), 'week_locked');
select pg_temp.check((select count(*) from pilot.my_notifications() where kind = 'timesheet_approved') = 1, '5 : B prévenu');
reset role;

-- ── 6. Absences et horaires ──
select pg_temp.login('a');
set local role authenticated;
select timeclock.save_absence(current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b',
  current_setting('t.week')::date + 8, 'sick', 420, 'Arrêt');
select pg_temp.check((select absence_min from timeclock.days(current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b',
  current_setting('t.week')::date + 8, current_setting('t.week')::date + 8)) = 420, '6 : absence comptée');
select pg_temp.expect_error(format('select timeclock.save_absence(%L, ''00000000-0000-4000-a000-00000000000c'', current_date, ''sick'', 60, '''')',
  current_setting('t.org')), 'not_found');
select pg_temp.expect_error(format('select timeclock.save_schedule(%L, ''00000000-0000-4000-a000-00000000000b'', ''[{"weekday":1,"start":"18:00","end":"08:00"}]'')',
  current_setting('t.org')), 'invalid_schedule');
select timeclock.save_schedule(current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b',
  '[{"weekday":1,"start":"09:00","end":"17:00","break_min":30},{"weekday":2,"start":"09:00","end":"17:00","break_min":30}]');
select pg_temp.check((select count(*) from timeclock.schedule_of(current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b')) = 2,
  '6 : deux jours d''horaires');

-- Semaine validée : absences verrouillées.
select pg_temp.expect_error(format('select timeclock.save_absence(%L, ''00000000-0000-4000-a000-00000000000b'', %L, ''other'', 60, '''')',
  current_setting('t.org'), current_setting('t.week')), 'week_locked');
reset role;
-- Absence venue de Ra RH : protégée ; un manager ne corrige pas ses propres heures.
insert into timeclock.absences (org_id, user_id, day, kind, minutes, source)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', current_date - 1, 'leave', 420, 'rh');
insert into pilot.memberships (org_id, user_id, role)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000c', 'manager');
select pg_temp.login('c');
set local role authenticated;
select pg_temp.expect_error(format('select timeclock.save_absence(%L, ''00000000-0000-4000-a000-00000000000b'', %L, ''leave'', 60, '''')',
  current_setting('t.org'), (current_date - 1)::text), 'managed_by_rh');
select pg_temp.expect_error(format('select timeclock.add_punch(%L, ''00000000-0000-4000-a000-00000000000c'', ''in'', now() - interval ''3 hours'', ''oubli'')',
  current_setting('t.org')), 'self_correction');
select pg_temp.expect_error(format('select timeclock.save_absence(%L, ''00000000-0000-4000-a000-00000000000c'', current_date, ''sick'', 60, '''')',
  current_setting('t.org')), 'self_correction');
reset role;
select pg_temp.login('a');
set local role authenticated;

-- ── 7. Réglages : admin seulement, valeurs vérifiées ──
select pg_temp.expect_error(format('select timeclock.save_settings(%L, ''{"timezone":"Mars/Olympus","daily_target_min":420,"weekly_target_min":2100,"ot_tier1_limit_min":2580,"ot_tier1_rate":25,"ot_tier2_rate":50,"late_tolerance_min":5}'')',
  current_setting('t.org')), 'invalid_settings');
select timeclock.save_settings(current_setting('t.org')::uuid,
  '{"timezone":"Europe/Paris","daily_target_min":420,"weekly_target_min":2340,"ot_tier1_limit_min":2580,"ot_tier1_rate":25,"ot_tier2_rate":50,"late_tolerance_min":10}');
select pg_temp.check((timeclock.get_settings(current_setting('t.org')::uuid)).weekly_target_min = 2340, '7 : 39 h enregistrées');
reset role;
select pg_temp.login('b');
set local role authenticated;
select pg_temp.expect_error(format('select timeclock.save_settings(%L, ''{}'')', current_setting('t.org')), 'forbidden');
select pg_temp.expect_error('insert into timeclock.punches (org_id, user_id, kind, at) values (gen_random_uuid(), ''00000000-0000-4000-a000-00000000000b'', ''in'', now())', '42501');
reset role;

select 'time : tous les tests passent' as resultat;
rollback;
