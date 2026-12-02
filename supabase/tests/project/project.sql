-- Ra Project (transaction annulée) : projets, tâches, droits par rôle,
-- dépendances sans boucle, statut bloqué par un prérequis, commentaires,
-- temps et budget, projet depuis une affaire gagnée de Ra CRM, isolation.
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
select set_config('t.org', pilot.create_org('Agence')::text, true);
reset role;
insert into pilot.memberships (org_id, user_id, role)
values (current_setting('t.org')::uuid, '00000000-0000-4000-a000-00000000000b', 'member');

-- ── 1. Projet et tâches ──
select pg_temp.login('a');
set local role authenticated;
select set_config('t.p', project.save_project(current_setting('t.org')::uuid, null,
  '{"code":"site-web","name":"Nouveau site","budget_cents":500000,"hourly_rate_cents":6000,"status":"active"}')::text, true);
select pg_temp.expect_error(format('select project.save_project(%L, null, ''{"code":"SITE-WEB","name":"Doublon"}'')', current_setting('t.org')), 'duplicate_code');
select set_config('t.t1', project.save_task(current_setting('t.p')::uuid, null, '{"title":"Maquettes","assignee":"00000000-0000-4000-a000-00000000000b","due_date":"2020-01-01"}')::text, true);
select set_config('t.t2', project.save_task(current_setting('t.p')::uuid, null, '{"title":"Intégration"}')::text, true);
select set_config('t.t3', project.save_task(current_setting('t.p')::uuid, null, '{"title":"Mise en ligne","milestone":true}')::text, true);
select pg_temp.expect_error(format('select project.save_task(%L, null, ''{"title":"x","assignee":"00000000-0000-4000-a000-00000000000d"}'')', current_setting('t.p')), 'not_member');

-- ── 2. Dépendances : chaîne t1 → t2 → t3, pas de boucle ──
select project.add_dependency(current_setting('t.t2')::uuid, current_setting('t.t1')::uuid);
select project.add_dependency(current_setting('t.t3')::uuid, current_setting('t.t2')::uuid);
select pg_temp.expect_error(format('select project.add_dependency(%L, %L)', current_setting('t.t1'), current_setting('t.t3')), 'dependency_cycle');
select pg_temp.expect_error(format('select project.move_task(%L, ''done'', null)', current_setting('t.t2')), 'blocked_by_dependency');
reset role;

-- ── 3. La personne assignée avance sa tâche, commente, saisit son temps ──
select pg_temp.login('b');
set local role authenticated;
select pg_temp.check((select count(*) from pilot.my_notifications() where kind = 'task_assigned') = 1, '3 : B prévenu de son assignation');
select project.move_task(current_setting('t.t1')::uuid, 'done', 1);
select pg_temp.expect_error(format('select project.move_task(%L, ''in_progress'', null)', current_setting('t.t2')), 'forbidden');
select pg_temp.expect_error(format('select project.save_task(%L, null, ''{"title":"Hors rôle"}'')', current_setting('t.p')), 'forbidden');
select project.add_comment(current_setting('t.t1')::uuid, 'Maquettes envoyées au client');
select project.log_time(current_setting('t.t1')::uuid, current_date, 150, '');
select pg_temp.expect_error(format('select project.log_time(%L, current_date + 1, 60, '''')', current_setting('t.t1')), 'invalid_time');
select pg_temp.expect_error(format('select project.log_time(%L, current_date, 60, '''')', current_setting('t.t2')), 'forbidden');
select pg_temp.check(jsonb_array_length(project.my_tasks(current_setting('t.org')::uuid)) = 0, '3 : plus de tâche ouverte pour B');
reset role;

-- ── 4. Budget consommé : 2 h 30 × 60 € + coût de 100 € = 250 € ──
select pg_temp.login('a');
set local role authenticated;
select project.add_cost(current_setting('t.p')::uuid, 'Licence thème', 10000, current_date);
select pg_temp.check((select (x ->> 'spent_cents')::int from jsonb_array_elements(project.projects_list(current_setting('t.org')::uuid)) x) = 25000,
  '4 : 250 € consommés');
select pg_temp.check((select (x ->> 'done')::int from jsonb_array_elements(project.projects_list(current_setting('t.org')::uuid)) x) = 1, '4 : une tâche faite');
select project.move_task(current_setting('t.t2')::uuid, 'done', null);
select pg_temp.check(jsonb_array_length(project.comments_of(current_setting('t.t1')::uuid)) = 1, '4 : commentaire visible');
reset role;
select pg_temp.check((select count(*) from pilot.events where kind = 'project.task_done') = 2, '4 : événements publiés');

-- ── 5. Projet depuis une affaire gagnée de Ra CRM ──
insert into crm.contacts (id, user_id, name, company) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-a000-00000000000a', 'Jean Dupont', 'Dupont SA');
insert into crm.deals (id, user_id, contact_id, title, amount_cents, stage, closed_on) values
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-e000-000000000001',
   'Refonte intranet', 1200000, 'won', current_date);
select pg_temp.login('a');
set local role authenticated;
select set_config('t.p2', project.from_deal(current_setting('t.org')::uuid, '00000000-0000-4000-e000-000000000002', 'INTRA')::text, true);
select pg_temp.check((project.project_get(current_setting('t.p2')::uuid) ->> 'client_name') = 'Dupont SA', '5 : client repris');
select pg_temp.expect_error(format('select project.from_deal(%L, ''00000000-0000-4000-e000-000000000002'', ''INTRA2'')', current_setting('t.org')), 'already_used');
reset role;
select pg_temp.login('b');
set local role authenticated;
select pg_temp.expect_error(format('select project.from_deal(%L, ''00000000-0000-4000-e000-000000000002'', ''X1'')', current_setting('t.org')), 'not_found');
reset role;

-- ── 6. Isolation ──
select pg_temp.login('d');
set local role authenticated;
select pg_temp.check((select count(*) from project.projects) = 0, '6 : D ne voit aucun projet');
select pg_temp.expect_error(format('select project.project_get(%L)', current_setting('t.p')), 'not_found');
select pg_temp.expect_error(format('select project.add_comment(%L, ''spam'')', current_setting('t.t1')), 'not_found');
reset role;

select 'project : tous les tests passent' as resultat;
rollback;
