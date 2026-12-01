-- Test de Ra CRM (transaction annulée : rien n'est enregistré).
-- Lancer : pnpm exec supabase db query --remote --yes -f supabase/tests/crm/crm.sql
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

-- ── 1. Contacts : création, modification, validation ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.c1', crm.save_contact(
  '{"name":"Paul Martin","company":"Boulangerie Paul","email":"paul@test.local","status":"prospect"}')::text, true);
select crm.save_contact(jsonb_build_object('id', current_setting('t.c1'), 'name', 'Paul Martin',
  'company', 'Paul SAS', 'status', 'prospect', 'notes', 'Aime les croissants'));
do $$ begin
  if (select company || '|' || notes from crm.contacts where id = current_setting('t.c1')::uuid)
     <> 'Paul SAS|Aime les croissants' then raise exception '1 : contact modifié attendu'; end if;
end $$;
select pg_temp.expect_error('select crm.save_contact(''{"name":" "}'')', 'invalid_contact');
select pg_temp.expect_error('select crm.save_contact(''{"name":"X","status":"ami"}'')', 'invalid_contact');

-- ── 2. Journal et tâches ──
select crm.add_activity(jsonb_build_object('contact_id', current_setting('t.c1'), 'kind', 'call',
  'body', 'Premier appel', 'happened_on', '2026-11-30'));
select pg_temp.expect_error(format('select crm.add_activity(%L)', jsonb_build_object(
  'contact_id', current_setting('t.c1'), 'kind', 'pigeon', 'body', 'x')), 'invalid_activity');
select set_config('t.k1', crm.save_task(jsonb_build_object('contact_id', current_setting('t.c1'),
  'title', 'Rappeler Paul', 'due_on', current_date - 1))::text, true);
select set_config('t.k2', crm.save_task(jsonb_build_object('title', 'Préparer la démo',
  'due_on', current_date))::text, true);
select crm.save_task(jsonb_build_object('title', 'Plus tard', 'due_on', current_date + 10));
select pg_temp.expect_error('select crm.save_task(''{"title":"X","due_on":"2026-02-31"}'')', 'invalid_task');
select pg_temp.expect_error('select crm.save_task(''{"title":" ","due_on":"2026-02-01"}'')', 'invalid_task');
select crm.set_task_done(current_setting('t.k2')::uuid, true);
do $$ begin
  if (select done_at from crm.tasks where id = current_setting('t.k2')::uuid) is null then
    raise exception '2 : tâche faite attendue'; end if;
end $$;
select crm.set_task_done(current_setting('t.k2')::uuid, false);

-- ── 3. Affaires : clôture et contact devenu client ──
select set_config('t.d1', crm.save_deal(jsonb_build_object('contact_id', current_setting('t.c1'),
  'title', 'Site vitrine', 'amount_cents', 250000, 'stage', 'proposal'))::text, true);
select crm.save_deal(jsonb_build_object('title', 'Logo', 'amount_cents', 40000, 'stage', 'new'));
do $$ begin
  if (select closed_on from crm.deals where id = current_setting('t.d1')::uuid) is not null then
    raise exception '3 : affaire ouverte sans date de clôture'; end if;
end $$;
select crm.save_deal(jsonb_build_object('id', current_setting('t.d1'), 'contact_id', current_setting('t.c1'),
  'title', 'Site vitrine', 'amount_cents', 250000, 'stage', 'won'));
do $$ begin
  if (select closed_on from crm.deals where id = current_setting('t.d1')::uuid) <> current_date then
    raise exception '3 : date de clôture attendue'; end if;
  if (select status from crm.contacts where id = current_setting('t.c1')::uuid) <> 'client' then
    raise exception '3 : le contact devient client'; end if;
end $$;
select pg_temp.expect_error('select crm.save_deal(''{"title":"X","amount_cents":-5,"stage":"new"}'')', 'invalid_deal');
select pg_temp.expect_error('select crm.save_deal(''{"title":"X","amount_cents":5,"stage":"rêve"}'')', 'invalid_deal');

-- ── 4. Passerelle Ra Pilot ──
do $$ declare d jsonb := crm.pilot_dashboard(); begin
  if (d ->> 'action_count')::int <> 2 or d -> 'actions' -> 0 ->> 'kind' <> 'crm_task_due'
     or d -> 'actions' -> 0 ->> 'title' <> 'Rappeler Paul'
     or d -> 'actions' -> 0 ->> 'contact_name' <> 'Paul Martin' then
    raise exception '4 : deux tâches à faire, la plus ancienne d''abord, obtenu %', d; end if;
  if (d ->> 'open_cents')::bigint <> 40000 or (d ->> 'open_count')::int <> 1 then
    raise exception '4 : pipeline ouvert de 400 €, obtenu %', d; end if;
  if (d ->> 'won_month_cents')::bigint <> 250000 or (d ->> 'won_month_count')::int <> 1 then
    raise exception '4 : 2 500 € gagnés ce mois, obtenu %', d; end if;
  if (d ->> 'overdue_count')::int <> 1 then raise exception '4 : une tâche en retard, obtenu %', d; end if;
end $$;
reset role;

-- ── 5. Isolation : B ne voit ni ne modifie rien de A ──
select pg_temp.login('b');
set local role authenticated;
do $$ begin
  if exists (select 1 from crm.contacts) or exists (select 1 from crm.deals)
     or exists (select 1 from crm.tasks) or exists (select 1 from crm.activities) then
    raise exception '5 : B ne lit rien de A'; end if;
  if (crm.pilot_dashboard() ->> 'action_count')::int <> 0 then raise exception '5 : tableau vide pour B'; end if;
end $$;
select pg_temp.expect_error(format('select crm.save_contact(%L)',
  jsonb_build_object('id', current_setting('t.c1'), 'name', 'Pirate')), 'not_found');
select pg_temp.expect_error(format('select crm.set_task_done(%L, true)', current_setting('t.k1')), 'not_found');
select pg_temp.expect_error(format('select crm.delete_deal(%L)', current_setting('t.d1')), 'not_found');
select pg_temp.expect_error(format('select crm.save_task(%L)', jsonb_build_object(
  'title', 'X', 'due_on', current_date, 'contact_id', current_setting('t.c1'))), 'not_found');
select pg_temp.expect_error('insert into crm.contacts (name) values (''x'')', '42501');
reset role;

-- ── 6. Sans compte : rien ──
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select pg_temp.expect_error('select * from crm.contacts', '42501');
select pg_temp.expect_error('select crm.pilot_dashboard()', '42501');
reset role;

-- ── 7. Archivage et suppressions ──
select pg_temp.login('a');
set local role authenticated;
select crm.archive_contact(current_setting('t.c1')::uuid);
do $$ begin
  if (select archived_at from crm.contacts where id = current_setting('t.c1')::uuid) is null then
    raise exception '7 : contact archivé'; end if;
end $$;
select crm.delete_task(current_setting('t.k1')::uuid);
select crm.delete_deal(current_setting('t.d1')::uuid);
do $$ begin
  if exists (select 1 from crm.tasks where id = current_setting('t.k1')::uuid)
     or exists (select 1 from crm.deals where id = current_setting('t.d1')::uuid) then
    raise exception '7 : suppressions attendues'; end if;
end $$;
reset role;

select 'crm.sql : tout est bon' as resultat;
rollback;
