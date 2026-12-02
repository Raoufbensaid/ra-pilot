-- Ra Analytics (transaction annulée) : réservé aux managers, chiffres tirés
-- des événements et des tableaux de bord des apps, comparaison de périodes.
begin;

insert into auth.users (id, email, aud, role, email_confirmed_at)
values
  ('00000000-0000-4000-a000-00000000000a', 'a@test.local', 'authenticated', 'authenticated', now()),
  ('00000000-0000-4000-a000-00000000000b', 'b@test.local', 'authenticated', 'authenticated', now()),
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
grant execute on function pg_temp.expect_error(text, text) to authenticated;
create function pg_temp.login(p_letter text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"00000000-0000-4000-a000-00000000000%s","role":"authenticated"}', p_letter), true);
$$;
create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'échec : %', label; end if;
end $$;
grant execute on function pg_temp.check(boolean, text) to authenticated;

select pg_temp.login('a');
set local role authenticated;
select set_config('t.org', pilot.create_org('Studio')::text, true);
select support.create_ticket(current_setting('t.org')::uuid, '{"subject":"Une","body":"question"}');
select support.create_ticket(current_setting('t.org')::uuid, '{"subject":"Deux","body":"question"}');
reset role;
insert into pilot.memberships (org_id, user_id, role)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'member');
-- Événements de la période précédente et montants.
insert into pilot.events (org_id, app, kind, payload, created_at) values
  (current_setting('t.org')::uuid, 'support', 'support.ticket_created', '{}', now() - interval '40 days'),
  (current_setting('t.org')::uuid, 'expense', 'expense.approved', '{"total_cents": 12000}', now()),
  (current_setting('t.org')::uuid, 'expense', 'expense.approved', '{"total_cents": 3000}', now() - interval '35 days'),
  (current_setting('t.org')::uuid, 'expense', 'expense.approved', '{"total_cents": "pas un nombre"}', now());

select pg_temp.login('a');
set local role authenticated;
select set_config('t.a', pilot.analytics(current_setting('t.org')::uuid, current_date - 29, current_date)::text, true);
select pg_temp.check((current_setting('t.a')::jsonb #>> '{events,support.ticket_created,cur}')::int = 2, 'tickets de la période');
select pg_temp.check((current_setting('t.a')::jsonb #>> '{events,support.ticket_created,prev}')::int = 1, 'période précédente');
select pg_temp.check((current_setting('t.a')::jsonb #>> '{sums,expense_approved_cents,cur}')::int = 12000, 'montant de la période');
select pg_temp.check((current_setting('t.a')::jsonb #>> '{sums,expense_approved_cents,prev}')::int = 3000, 'montant précédent');
select pg_temp.check((current_setting('t.a')::jsonb #>> '{snapshots,support,open}')::int = 2, 'tableau de bord Ra Support');
select pg_temp.check(current_setting('t.a')::jsonb -> 'worked_min' is not null, 'heures pointées');
select pg_temp.check(current_setting('t.a')::jsonb -> 'weekly' <> '[]'::jsonb, 'activité par semaine');
select pg_temp.expect_error(format('select pilot.analytics(%L, current_date, current_date - 1)', current_setting('t.org')), 'invalid_period');
select pg_temp.expect_error('select pilot.analytics_safe(''select 1'', null, null, null)', '42501');
reset role;

select pg_temp.login('b');
set local role authenticated;
select pg_temp.expect_error(format('select pilot.analytics(%L, current_date - 29, current_date)', current_setting('t.org')), 'forbidden');
reset role;
select pg_temp.login('d');
set local role authenticated;
select pg_temp.expect_error(format('select pilot.analytics(%L, current_date - 29, current_date)', current_setting('t.org')), 'forbidden');
reset role;

select 'analytics : tous les tests passent' as resultat;
rollback;
