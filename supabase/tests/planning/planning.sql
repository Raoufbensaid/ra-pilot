-- Ra Planning (transaction annulée) : créneaux, chevauchements, avertissements,
-- publication, échanges, copie de semaine, prévu / réalisé, isolation.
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
create function pg_temp.shift(p_user text, p_day date, p_start text, p_end text, p_break int default 0) returns jsonb
language sql as $$
  select jsonb_build_object('user_id', '00000000-0000-4000-a000-00000000000' || p_user, 'day', p_day,
                            'start_time', p_start, 'end_time', p_end, 'break_min', p_break);
$$;
grant execute on function pg_temp.shift(text, date, text, text, int) to authenticated;

select pg_temp.login('a');
set local role authenticated;
select set_config('t.org', pilot.create_org('Boutique')::text, true);
reset role;
insert into pilot.memberships (org_id, user_id, role) values
  (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'member'),
  (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000c', 'member');
select set_config('t.mon', (date_trunc('week', current_date + 7))::date::text, true);

-- ── 1. Créneaux, chevauchement, nuit, repos ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.s1', (planning.save_shift(current_setting('t.org')::uuid, null,
  pg_temp.shift('b', current_setting('t.mon')::date, '09:00', '17:00', 60)) ->> 'id'), true);
select pg_temp.expect_error(format('select planning.save_shift(%L, null, %L)', current_setting('t.org'),
  pg_temp.shift('b', current_setting('t.mon')::date, '16:00', '20:00')), 'overlap');
select pg_temp.expect_error(format('select planning.save_shift(%L, null, %L)', current_setting('t.org'),
  pg_temp.shift('d', current_setting('t.mon')::date, '09:00', '12:00')), 'not_member');
select pg_temp.expect_error(format('select planning.save_shift(%L, null, %L)', current_setting('t.org'),
  pg_temp.shift('b', current_setting('t.mon')::date, '09:00', '09:00')), 'invalid_shift');
-- Nuit de C : 22 h → 6 h (8 h), puis 10 h le lendemain : repos trop court.
select planning.save_shift(current_setting('t.org')::uuid, null,
  pg_temp.shift('c', current_setting('t.mon')::date, '22:00', '06:00'));
select pg_temp.check((select minutes from planning.shifts_between(current_setting('t.org')::uuid,
  current_setting('t.mon')::date, current_setting('t.mon')::date) where user_id = '00000000-0000-4000-a000-00000000000c') = 480,
  '1 : nuit de 8 h');
select pg_temp.check((planning.save_shift(current_setting('t.org')::uuid, null,
  pg_temp.shift('c', current_setting('t.mon')::date + 1, '10:00', '18:00')) -> 'warnings') ? 'short_rest',
  '1 : repos de moins de 11 h signalé');
select pg_temp.expect_error(format('select planning.save_shift(%L, null, %L)', current_setting('t.org'),
  pg_temp.shift('c', current_setting('t.mon')::date + 1, '05:00', '07:00')), 'overlap');
reset role;

-- ── 2. Indisponibilité déclarée par B, puis signalée au manager ──
select pg_temp.login('b');
set local role authenticated;
select planning.save_unavailability(current_setting('t.org')::uuid, null, current_setting('t.mon')::date + 1, null, null, 'Rendez-vous');
select pg_temp.expect_error(format('select planning.save_unavailability(%L, ''00000000-0000-4000-a000-00000000000c'', current_date, null, null, '''')',
  current_setting('t.org')), 'forbidden');
select pg_temp.expect_error(format('select planning.save_shift(%L, null, %L)', current_setting('t.org'),
  pg_temp.shift('b', current_setting('t.mon')::date + 2, '09:00', '12:00')), 'forbidden');
-- Avant publication, B ne voit que ses propres brouillons.
select pg_temp.check((select count(*) from planning.shifts_between(current_setting('t.org')::uuid,
  current_setting('t.mon')::date, current_setting('t.mon')::date + 6)) = 1, '2 : B voit son seul créneau');
reset role;
select pg_temp.login('a');
set local role authenticated;
select pg_temp.check((planning.save_shift(current_setting('t.org')::uuid, null,
  pg_temp.shift('b', current_setting('t.mon')::date + 1, '09:00', '12:00')) -> 'warnings') ? 'unavailable',
  '2 : indisponibilité signalée');

-- ── 3. Publication : B prévenu, tout le monde voit ──
select pg_temp.check(planning.publish(current_setting('t.org')::uuid, current_setting('t.mon')::date,
  current_setting('t.mon')::date + 6) = 4, '3 : quatre créneaux publiés');
reset role;
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check((select count(*) from planning.shifts_between(current_setting('t.org')::uuid,
  current_setting('t.mon')::date, current_setting('t.mon')::date + 6)) = 4, '3 : B voit tout le planning publié');
select pg_temp.check((select count(*) from pilot.my_notifications() where kind = 'planning_published') = 1, '3 : B prévenu');

-- ── 4. Échange : B propose à C, C accepte, A valide ──
select set_config('t.swap', planning.request_swap(current_setting('t.s1')::uuid, '00000000-0000-4000-a000-00000000000c', 'Rendez-vous médical')::text, true);
select pg_temp.expect_error(format('select planning.request_swap(%L, ''00000000-0000-4000-a000-00000000000c'', '''')',
  current_setting('t.s1')), 'already_requested');
reset role;
select pg_temp.login('c');
set local role authenticated;
select planning.respond_swap(current_setting('t.swap')::uuid, true);
select pg_temp.expect_error(format('select planning.decide_swap(%L, true)', current_setting('t.swap')), 'forbidden');
reset role;
select pg_temp.login('a');
set local role authenticated;
select planning.decide_swap(current_setting('t.swap')::uuid, true);
select pg_temp.check((select user_id from planning.shifts_between(current_setting('t.org')::uuid,
  current_setting('t.mon')::date, current_setting('t.mon')::date) where id = current_setting('t.s1')::uuid)
  = '00000000-0000-4000-a000-00000000000c', '4 : créneau passé à C');

-- ── 5. Copie de semaine et prévu / réalisé ──
select pg_temp.check(planning.copy_week(current_setting('t.org')::uuid, current_setting('t.mon')::date,
  current_setting('t.mon')::date + 7) = 4, '5 : quatre créneaux copiés');
select pg_temp.check((select count(*) from planning.shifts_between(current_setting('t.org')::uuid,
  current_setting('t.mon')::date + 7, current_setting('t.mon')::date + 13) where status = 'draft') = 4, '5 : en brouillon');
select pg_temp.check((select planned_min from planning.vs_actual(current_setting('t.org')::uuid,
  current_setting('t.mon')::date, current_setting('t.mon')::date + 6)
  where user_id = '00000000-0000-4000-a000-00000000000b') = 180, '5 : 3 h prévues pour B');
reset role;

-- ── 6. Isolation ──
select pg_temp.login('d');
set local role authenticated;
select pg_temp.check((select count(*) from planning.shifts) = 0, '6 : D ne voit aucun créneau');
select pg_temp.expect_error(format('select * from planning.shifts_between(%L, current_date, current_date)',
  current_setting('t.org')), 'forbidden');
select pg_temp.expect_error(format('select * from planning.vs_actual(%L, current_date, current_date)',
  current_setting('t.org')), 'forbidden');
reset role;

select 'planning : tous les tests passent' as resultat;
rollback;
