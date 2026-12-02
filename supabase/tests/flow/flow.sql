-- Ra Flow (transaction annulée) : validation, déclenchement par un événement,
-- conditions, idempotence, validation par un manager, attente, reprise,
-- actions dans d'autres apps, échec sans blocage, pas de boucle, flux
-- quotidien, droits et isolation.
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

select pg_temp.login('a');
set local role authenticated;
select set_config('t.org', pilot.create_org('Atelier')::text, true);
select set_config('t.p', project.save_project(current_setting('t.org')::uuid, null, '{"code":"SAV","name":"Après-vente"}')::text, true);
reset role;
insert into pilot.memberships (org_id, user_id, role)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'member');
-- Une autre organisation, pour l'isolation.
select pg_temp.login('d');
set local role authenticated;
select set_config('t.org_d', pilot.create_org('Ailleurs')::text, true);
select set_config('t.p_d', project.save_project(current_setting('t.org_d')::uuid, null, '{"code":"XX","name":"Autre"}')::text, true);
reset role;

-- ── 1. Règles partagées avec @ra/flow-core ──
select pg_temp.check(flow.matches('[{"field":"priority","op":"in","value":"high, urgent"}]', '{"priority":"urgent"}'), '1 : in');
select pg_temp.check(not flow.matches('[{"field":"missing","op":"neq","value":"x"}]', '{}'), '1 : champ absent');
select pg_temp.check(flow.matches('[{"field":"total_cents","op":"gt","value":"10000"}]', '{"total_cents":12000}'), '1 : nombre');
select pg_temp.check(not flow.matches('[{"field":"title","op":"gt","value":"1"}]', '{"title":"abc"}'), '1 : pas un nombre');
select pg_temp.check(flow.render('Demande n° {{number}} ({{x}})', '{"number":7}') = 'Demande n° 7 ()', '1 : modèle de texte');
select pg_temp.check(not flow.valid_actions('[{"type":"wait","minutes":0}]'), '1 : attente nulle refusée');
select pg_temp.check(not flow.valid_actions('[{"type":"shell","cmd":"rm"}]'), '1 : action inconnue refusée');

-- ── 2. Création et droits ──
select pg_temp.login('b');
set local role authenticated;
select pg_temp.expect_error(format('select flow.save_workflow(%L, null, ''{"name":"x","trigger":"manual","actions":[{"type":"log","message":"x"}]}'')',
  current_setting('t.org')), 'forbidden');
select pg_temp.expect_error(format('select flow.workflows_list(%L)', current_setting('t.org')), 'forbidden');
reset role;
select pg_temp.login('a');
set local role authenticated;
select pg_temp.expect_error(format('select flow.save_workflow(%L, null, ''{"name":"x","trigger":"manual","actions":[]}'')',
  current_setting('t.org')), 'invalid_workflow');
select set_config('t.w1', flow.save_workflow(current_setting('t.org')::uuid, null, jsonb_build_object(
  'name', 'Demandes urgentes',
  'trigger', 'support.ticket_created',
  'conditions', '[{"field":"priority","op":"eq","value":"urgent"}]'::jsonb,
  'actions', jsonb_build_array(
    jsonb_build_object('type', 'notify', 'to', 'role:manager', 'title', 'Urgent : n° {{number}}'),
    jsonb_build_object('type', 'approval', 'role', 'manager', 'title', 'Ouvrir une tâche SAV ?'),
    jsonb_build_object('type', 'wait', 'minutes', 30),
    jsonb_build_object('type', 'create_task', 'project_id', current_setting('t.p'), 'title', 'Rappeler le client n° {{number}}')
  )))::text, true);
-- Un flux inactif ne réagit pas.
select support.create_ticket(current_setting('t.org')::uuid, '{"subject":"Panne totale","body":"urgent, tout est bloqué"}');
select pg_temp.check((select count(*) from flow.runs) = 0, '2 : inactif, aucun passage');
select flow.set_active(current_setting('t.w1')::uuid, true);

-- ── 3. Déclenchement, conditions, validation, attente, reprise ──
select support.create_ticket(current_setting('t.org')::uuid, '{"subject":"Question","body":"simple question"}');
select support.create_ticket(current_setting('t.org')::uuid, '{"subject":"Panne","body":"urgent, bloqué"}');
reset role;
select pg_temp.check((select count(*) from flow.runs where status = 'skipped') = 1, '3 : conditions non remplies');
select set_config('t.run', (select id::text from flow.runs where status = 'approval'), true);
select pg_temp.check(current_setting('t.run') <> '', '3 : en attente de validation');
select pg_temp.check((select count(*) from pilot.notifications where kind = 'flow' and title like 'Urgent : n° %') >= 1, '3 : managers prévenus');

-- Idempotence : le même événement ne relance pas le flux.
select pg_temp.check(flow.start(current_setting('t.w1')::uuid, (select event_key from flow.runs where id = current_setting('t.run')::uuid), '{}') is null,
  '3 : même événement, pas de second passage');

select set_config('t.ap', (select id::text from flow.approvals limit 1), true);
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check(jsonb_array_length(flow.approvals_list(current_setting('t.org')::uuid)) = 0, '3 : un membre ne voit pas les validations de managers');
select pg_temp.expect_error(format('select flow.decide(%L, true)', current_setting('t.ap')), 'forbidden');
reset role;
select pg_temp.login('a');
set local role authenticated;
select flow.decide(current_setting('t.ap')::uuid, true);
select pg_temp.expect_error(format('select flow.decide(%L, true)', current_setting('t.ap')), 'already_decided');
select flow.tick(current_setting('t.org')::uuid);
reset role;
select pg_temp.check((select status = 'waiting' and resume_at > now() from flow.runs where id = current_setting('t.run')::uuid), '3 : attente de 30 min');
update flow.runs set resume_at = now() - interval '1 minute' where id = current_setting('t.run')::uuid;
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check((flow.tick(current_setting('t.org')::uuid) ->> 'resumed')::int = 1, '3 : reprise par n''importe quel membre');
reset role;
select pg_temp.check((select status = 'done' from flow.runs where id = current_setting('t.run')::uuid), '3 : terminé');
select pg_temp.check((select count(*) from project.tasks where project_id = current_setting('t.p')::uuid and title like 'Rappeler le client n° %') = 1,
  '3 : tâche créée dans Ra Project');

-- ── 4. Refus, échec sans blocage, pas de boucle, isolation des actions ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.w2', flow.save_workflow(current_setting('t.org')::uuid, null, jsonb_build_object(
  'name', 'Mauvais projet', 'trigger', 'project.task_done',
  'actions', jsonb_build_array(jsonb_build_object('type', 'create_task', 'project_id', current_setting('t.p_d'), 'title', 'intrusion'))))::text, true);
select flow.set_active(current_setting('t.w2')::uuid, true);
select set_config('t.t1', project.save_task(current_setting('t.p')::uuid, null, '{"title":"Livrer"}')::text, true);
select project.move_task(current_setting('t.t1')::uuid, 'done', null);
reset role;
select pg_temp.check((select status from project.tasks where id = current_setting('t.t1')::uuid) = 'done', '4 : l''app n''est pas bloquée par l''échec du flux');
select pg_temp.check((select status = 'failed' and error = 'project_not_found' from flow.runs where workflow_id = current_setting('t.w2')::uuid),
  '4 : échec noté, rien créé ailleurs');
select pg_temp.check((select count(*) from project.tasks where project_id = current_setting('t.p_d')::uuid) = 0, '4 : autre organisation intacte');

select pg_temp.login('a');
set local role authenticated;
select set_config('t.w3', flow.save_workflow(current_setting('t.org')::uuid, null, jsonb_build_object(
  'name', 'Boucle', 'trigger', 'support.ticket_created',
  'actions', '[{"type":"create_ticket","subject":"Suite de {{number}}","body":"auto","priority":"low"}]'::jsonb))::text, true);
select flow.set_active(current_setting('t.w3')::uuid, true);
select flow.set_active(current_setting('t.w1')::uuid, false);
select support.create_ticket(current_setting('t.org')::uuid, '{"subject":"Départ","body":"x"}');
reset role;
select pg_temp.check((select count(*) from support.tickets where subject like 'Suite de %') = 1, '4 : une seule demande créée, pas de boucle');

-- Refus d'une validation : le passage s'arrête.
select pg_temp.login('a');
set local role authenticated;
select set_config('t.w4', flow.save_workflow(current_setting('t.org')::uuid, null,
  '{"name":"Manuel","trigger":"manual","actions":[{"type":"approval","role":"admin","title":"OK ?"},{"type":"log","message":"après"}]}')::text, true);
select set_config('t.run4', flow.run_now(current_setting('t.w4')::uuid, '{}')::text, true);
select flow.decide((select id from flow.approvals where run_id = current_setting('t.run4')::uuid), false);
select pg_temp.check((flow.run_get(current_setting('t.run4')::uuid) ->> 'status') = 'rejected', '4 : refusé, arrêté');
select flow.run_now(current_setting('t.w4')::uuid, '{}');
select pg_temp.expect_error(format('select flow.save_workflow(%L, %L, ''{"name":"x","trigger":"manual","actions":[{"type":"log","message":"x"}]}'')',
  current_setting('t.org'), current_setting('t.w4')), 'runs_in_progress');

-- ── 5. Flux quotidien : une fois par jour ──
select set_config('t.w5', flow.save_workflow(current_setting('t.org')::uuid, null,
  '{"name":"Chaque jour","trigger":"daily","actions":[{"type":"notify","to":"role:manager","title":"Bonjour"}]}')::text, true);
select flow.set_active(current_setting('t.w5')::uuid, true);
select flow.tick(current_setting('t.org')::uuid);
select flow.tick(current_setting('t.org')::uuid);
reset role;
select pg_temp.check((select count(*) from flow.runs where workflow_id = current_setting('t.w5')::uuid) = 1, '5 : une seule fois par jour');

-- ── 6. Isolation ──
select pg_temp.login('d');
set local role authenticated;
select pg_temp.check((select count(*) from flow.workflows) = 0 and (select count(*) from flow.runs) = 0, '6 : D ne voit rien');
select pg_temp.expect_error(format('select flow.run_get(%L)', current_setting('t.run')), 'not_found');
select pg_temp.expect_error(format('select flow.run_now(%L, null)', current_setting('t.w4')), 'forbidden');
select pg_temp.expect_error(format('select flow.decide(%L, true)', current_setting('t.ap')), 'not_found');
reset role;

select 'flow : tous les tests passent' as resultat;
rollback;
