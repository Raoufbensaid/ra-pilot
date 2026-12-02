-- Ra Project : projets, tâches et sous-tâches, priorités, échéances, jalons,
-- dépendances (sans boucle), commentaires, temps passé, budget, rapports.
-- Liens : création depuis une affaire gagnée de Ra CRM ; temps passé comparé
-- aux heures pointées de Ra Time ; pièces jointes dans Ra Docs (rattachement
-- « project »).
--
-- Règles :
-- - tout membre lit les projets de son organisation et commente ;
-- - le responsable du projet ou un manager modifie le projet et ses tâches ;
--   la personne assignée change le statut de sa tâche et saisit son temps ;
-- - budget consommé = temps passé × taux horaire + coûts saisis.

-- ── 1. Tables ────────────────────────────────────────────────────────────
create table project.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9-]{2,20}$'),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  status text not null default 'planning' check (status in ('planning', 'active', 'on_hold', 'done', 'cancelled')),
  owner_user_id uuid references auth.users (id) on delete set null,
  team_id uuid references pilot.teams (id) on delete set null,
  client_name text not null default '' check (char_length(client_name) <= 200),
  crm_deal_id uuid,
  start_date date,
  due_date date,
  budget_cents bigint not null default 0 check (budget_cents between 0 and 100000000000),
  hourly_rate_cents bigint not null default 0 check (hourly_rate_cents between 0 and 10000000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (org_id, code),
  check (due_date is null or start_date is null or due_date >= start_date)
);
create unique index projects_deal on project.projects (org_id, crm_deal_id) where crm_deal_id is not null;

create table project.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  project_id uuid not null references project.projects (id) on delete cascade,
  parent_id uuid references project.tasks (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  description text not null default '' check (char_length(description) <= 5000),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'review', 'done')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  assignee uuid references auth.users (id) on delete set null,
  start_date date,
  due_date date,
  estimate_min int check (estimate_min is null or estimate_min between 0 and 100000),
  milestone boolean not null default false,
  position int not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (due_date is null or start_date is null or due_date >= start_date)
);
create index tasks_project on project.tasks (project_id, status, position);
create index tasks_assignee on project.tasks (org_id, assignee, due_date);

create table project.dependencies (
  task_id uuid not null references project.tasks (id) on delete cascade,
  depends_on uuid not null references project.tasks (id) on delete cascade,
  primary key (task_id, depends_on),
  check (task_id <> depends_on)
);

create table project.comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references project.tasks (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);

create table project.time_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  task_id uuid not null references project.tasks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  minutes int not null check (minutes between 1 and 1440),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index time_logs_task on project.time_logs (task_id);
create index time_logs_user on project.time_logs (org_id, user_id, day);

create table project.costs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references project.projects (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 200),
  amount_cents bigint not null check (amount_cents between 0 and 100000000000),
  day date not null default current_date,
  created_at timestamptz not null default now()
);

create policy "projects: membres" on project.projects for select to authenticated using (pilot.is_member(org_id));
create policy "tasks: membres" on project.tasks for select to authenticated using (pilot.is_member(org_id));
create policy "dependencies: membres" on project.dependencies for select to authenticated using (
  exists (select 1 from project.tasks t where t.id = task_id and pilot.is_member(t.org_id)));
create policy "comments: membres" on project.comments for select to authenticated using (
  exists (select 1 from project.tasks t where t.id = task_id and pilot.is_member(t.org_id)));
create policy "time_logs: membres" on project.time_logs for select to authenticated using (pilot.is_member(org_id));
create policy "costs: membres" on project.costs for select to authenticated using (
  exists (select 1 from project.projects p where p.id = project_id and pilot.is_member(p.org_id)));
revoke insert, update, delete, truncate on project.projects, project.tasks, project.dependencies, project.comments,
  project.time_logs, project.costs from anon, authenticated;

-- ── 2. Aides ─────────────────────────────────────────────────────────────
create function project.load(p_id uuid)
returns project.projects
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_p project.projects;
begin
  select * into v_p from project.projects where id = p_id;
  if v_p.id is null or not pilot.is_member(v_p.org_id) then raise exception 'not_found'; end if;
  return v_p;
end;
$$;

create function project.can_manage(p_project project.projects)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(pilot.has_role(p_project.org_id, 'manager'), false)
      or coalesce(p_project.owner_user_id = (select auth.uid()), false);
$$;

-- ── 3. Projets ───────────────────────────────────────────────────────────
create function project.save_project(p_org uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_owner uuid;
  v_team uuid;
  v_old project.projects;
begin
  perform pilot.require_role(p_org, 'member');
  begin
    v_owner := coalesce(nullif(p ->> 'owner_user_id', '')::uuid, (select auth.uid()));
    v_team := nullif(p ->> 'team_id', '')::uuid;
  exception when others then raise exception 'invalid_project';
  end;
  if not pilot.is_member_of(p_org, v_owner) then raise exception 'not_member'; end if;
  if v_team is not null and not exists (select 1 from pilot.teams where id = v_team and org_id = p_org) then raise exception 'not_found'; end if;
  if v_id is not null then
    v_old := project.load(v_id);
    if v_old.org_id <> p_org or not project.can_manage(v_old) then raise exception 'forbidden'; end if;
  end if;
  begin
    if v_id is null then
      insert into project.projects (org_id, code, name, description, status, owner_user_id, team_id, client_name,
                                    start_date, due_date, budget_cents, hourly_rate_cents, created_by)
      values (p_org, upper(btrim(p ->> 'code')), btrim(p ->> 'name'), coalesce(p ->> 'description', ''),
              coalesce(nullif(p ->> 'status', ''), 'planning'), v_owner, v_team, coalesce(p ->> 'client_name', ''),
              nullif(p ->> 'start_date', '')::date, nullif(p ->> 'due_date', '')::date, coalesce((p ->> 'budget_cents')::bigint, 0),
              coalesce((p ->> 'hourly_rate_cents')::bigint, 0), (select auth.uid()))
      returning id into v_id;
    else
      update project.projects set code = upper(btrim(p ->> 'code')), name = btrim(p ->> 'name'),
             description = coalesce(p ->> 'description', ''), status = coalesce(nullif(p ->> 'status', ''), status),
             owner_user_id = v_owner, team_id = v_team, client_name = coalesce(p ->> 'client_name', ''),
             start_date = nullif(p ->> 'start_date', '')::date, due_date = nullif(p ->> 'due_date', '')::date,
             budget_cents = coalesce((p ->> 'budget_cents')::bigint, 0), hourly_rate_cents = coalesce((p ->> 'hourly_rate_cents')::bigint, 0)
       where id = v_id;
    end if;
  exception
    when unique_violation then raise exception 'duplicate_code';
    when others then raise exception 'invalid_project';
  end;
  perform pilot.audit(p_org, 'project', case when p_id is null then 'project.create' else 'project.update' end,
                      'project', v_id::text, jsonb_build_object('code', upper(btrim(p ->> 'code'))));
  if p_id is null then
    perform pilot.emit(p_org, 'project', 'project.created', v_id::text,
                       jsonb_build_object('code', upper(btrim(p ->> 'code')), 'name', btrim(p ->> 'name')));
  end if;
  return v_id;
end;
$$;

create function project.projects_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'code', p.code, 'name', p.name, 'status', p.status, 'client_name', p.client_name,
      'owner_label', coalesce(pilot.user_label(p.owner_user_id), ''), 'start_date', p.start_date, 'due_date', p.due_date,
      'budget_cents', p.budget_cents,
      'tasks', (select count(*) from project.tasks t where t.project_id = p.id),
      'done', (select count(*) from project.tasks t where t.project_id = p.id and t.status = 'done'),
      'late', (select count(*) from project.tasks t where t.project_id = p.id and t.status <> 'done' and t.due_date < current_date),
      'spent_cents', (select coalesce(sum(l.minutes), 0) * p.hourly_rate_cents / 60 from project.time_logs l
                        join project.tasks t on t.id = l.task_id where t.project_id = p.id)
                     + (select coalesce(sum(c.amount_cents), 0) from project.costs c where c.project_id = p.id))
      order by case p.status when 'active' then 0 when 'planning' then 1 when 'on_hold' then 2 else 3 end, p.due_date nulls last)
    from project.projects p where p.org_id = p_org), '[]'::jsonb);
end;
$$;

create function project.project_get(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_p project.projects := project.load(p_id);
begin
  return to_jsonb(v_p) || jsonb_build_object(
    'owner_label', coalesce(pilot.user_label(v_p.owner_user_id), ''),
    'can_manage', project.can_manage(v_p),
    'tasks', coalesce((select jsonb_agg(to_jsonb(t) - 'org_id' || jsonb_build_object(
        'assignee_label', coalesce(pilot.user_label(t.assignee), ''),
        'logged_min', (select coalesce(sum(minutes), 0) from project.time_logs l where l.task_id = t.id),
        'comments', (select count(*) from project.comments c where c.task_id = t.id))
        order by t.position, t.created_at) from project.tasks t where t.project_id = p_id), '[]'::jsonb),
    'dependencies', coalesce((select jsonb_agg(jsonb_build_object('task_id', d.task_id, 'depends_on', d.depends_on))
        from project.dependencies d join project.tasks t on t.id = d.task_id where t.project_id = p_id), '[]'::jsonb),
    'costs', coalesce((select jsonb_agg(to_jsonb(c) order by c.day desc) from project.costs c where c.project_id = p_id), '[]'::jsonb),
    'logged_min', (select coalesce(sum(l.minutes), 0) from project.time_logs l join project.tasks t on t.id = l.task_id
                    where t.project_id = p_id),
    'docs', (select count(*) from docs.documents d where d.org_id = v_p.org_id and d.entity_kind = 'project'
                and d.entity_id = v_p.id::text and d.archived_at is null and docs.can_read(d)));
end;
$$;

-- ── 4. Tâches ────────────────────────────────────────────────────────────
create function project.save_task(p_project uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p project.projects := project.load(p_project);
  v_id uuid := p_id;
  v_assignee uuid;
  v_parent uuid;
  v_old project.tasks;
begin
  begin
    v_assignee := nullif(p ->> 'assignee', '')::uuid;
    v_parent := nullif(p ->> 'parent_id', '')::uuid;
  exception when others then raise exception 'invalid_task';
  end;
  if v_assignee is not null and not pilot.is_member_of(v_p.org_id, v_assignee) then raise exception 'not_member'; end if;
  if v_parent is not null and not exists (select 1 from project.tasks where id = v_parent and project_id = p_project and parent_id is null) then
    raise exception 'invalid_parent';
  end if;
  if v_id is null then
    if not project.can_manage(v_p) then raise exception 'forbidden'; end if;
  else
    select * into v_old from project.tasks where id = v_id and project_id = p_project;
    if v_old.id is null then raise exception 'not_found'; end if;
    if not project.can_manage(v_p) then raise exception 'forbidden'; end if;
  end if;
  begin
    if v_id is null then
      insert into project.tasks (org_id, project_id, parent_id, title, description, priority, assignee, start_date, due_date,
                                 estimate_min, milestone, position)
      values (v_p.org_id, p_project, v_parent, btrim(p ->> 'title'), coalesce(p ->> 'description', ''),
              coalesce(nullif(p ->> 'priority', ''), 'normal'), v_assignee, nullif(p ->> 'start_date', '')::date,
              nullif(p ->> 'due_date', '')::date, nullif(p ->> 'estimate_min', '')::int,
              coalesce((p ->> 'milestone')::boolean, false),
              (select coalesce(max(position), 0) + 1 from project.tasks where project_id = p_project))
      returning id into v_id;
    else
      update project.tasks set parent_id = v_parent, title = btrim(p ->> 'title'), description = coalesce(p ->> 'description', ''),
             priority = coalesce(nullif(p ->> 'priority', ''), priority), assignee = v_assignee,
             start_date = nullif(p ->> 'start_date', '')::date, due_date = nullif(p ->> 'due_date', '')::date,
             estimate_min = nullif(p ->> 'estimate_min', '')::int, milestone = coalesce((p ->> 'milestone')::boolean, false)
       where id = v_id;
    end if;
  exception when others then raise exception 'invalid_task';
  end;
  if v_assignee is not null and v_assignee is distinct from v_old.assignee and v_assignee <> (select auth.uid()) then
    perform pilot.notify(v_p.org_id, v_assignee, 'project', 'task_assigned',
                         'Nouvelle tâche : ' || btrim(p ->> 'title'), v_p.code || ' · ' || v_p.name, '/project/p/' || p_project);
  end if;
  return v_id;
end;
$$;

-- Statut (Kanban) : le responsable, un manager ou la personne assignée.
create function project.move_task(p_id uuid, p_status text, p_position int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t project.tasks;
  v_p project.projects;
begin
  select * into v_t from project.tasks where id = p_id for update;
  if v_t.id is null then raise exception 'not_found'; end if;
  v_p := project.load(v_t.project_id);
  if not (project.can_manage(v_p) or coalesce(v_t.assignee = (select auth.uid()), false)) then raise exception 'forbidden'; end if;
  if p_status not in ('todo', 'in_progress', 'review', 'done') then raise exception 'invalid_status'; end if;
  -- Une tâche ne se termine pas avant ses prérequis.
  if p_status = 'done' and exists (select 1 from project.dependencies d join project.tasks x on x.id = d.depends_on
                                    where d.task_id = p_id and x.status <> 'done') then
    raise exception 'blocked_by_dependency';
  end if;
  update project.tasks set status = p_status, position = coalesce(p_position, position),
         completed_at = case when p_status = 'done' then coalesce(completed_at, now()) end
   where id = p_id;
  if p_status = 'done' and v_t.status <> 'done' then
    perform pilot.emit(v_p.org_id, 'project', 'project.task_done', p_id::text,
                       jsonb_build_object('project_id', v_p.id, 'title', v_t.title, 'milestone', v_t.milestone));
  end if;
end;
$$;

create function project.delete_task(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t project.tasks;
begin
  select * into v_t from project.tasks where id = p_id;
  if v_t.id is null then raise exception 'not_found'; end if;
  if not project.can_manage(project.load(v_t.project_id)) then raise exception 'forbidden'; end if;
  delete from project.tasks where id = p_id;
end;
$$;

create function project.add_dependency(p_task uuid, p_depends_on uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t project.tasks;
begin
  select * into v_t from project.tasks where id = p_task;
  if v_t.id is null or not exists (select 1 from project.tasks where id = p_depends_on and project_id = v_t.project_id) then
    raise exception 'not_found';
  end if;
  if not project.can_manage(project.load(v_t.project_id)) then raise exception 'forbidden'; end if;
  -- Boucle si la tâche est déjà, directement ou non, un prérequis de l'autre.
  if p_task = p_depends_on or exists (
    with recursive up(id) as (
      select depends_on from project.dependencies where task_id = p_depends_on
      union select d.depends_on from project.dependencies d join up on d.task_id = up.id)
    select 1 from up where id = p_task) then
    raise exception 'dependency_cycle';
  end if;
  insert into project.dependencies (task_id, depends_on) values (p_task, p_depends_on) on conflict do nothing;
end;
$$;

create function project.remove_dependency(p_task uuid, p_depends_on uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t project.tasks;
begin
  select * into v_t from project.tasks where id = p_task;
  if v_t.id is null then raise exception 'not_found'; end if;
  if not project.can_manage(project.load(v_t.project_id)) then raise exception 'forbidden'; end if;
  delete from project.dependencies where task_id = p_task and depends_on = p_depends_on;
end;
$$;

-- ── 5. Commentaires et temps passé ───────────────────────────────────────
create function project.add_comment(p_task uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t project.tasks;
  v_p project.projects;
  v_id uuid;
begin
  select * into v_t from project.tasks where id = p_task;
  if v_t.id is null then raise exception 'not_found'; end if;
  v_p := project.load(v_t.project_id);
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 5000 then raise exception 'invalid_comment'; end if;
  insert into project.comments (task_id, user_id, body) values (p_task, (select auth.uid()), btrim(p_body)) returning id into v_id;
  if v_t.assignee is not null and v_t.assignee <> (select auth.uid()) then
    perform pilot.notify(v_p.org_id, v_t.assignee, 'project', 'task_comment',
                         pilot.user_label((select auth.uid())) || ' a commenté « ' || v_t.title || ' »', left(btrim(p_body), 200),
                         '/project/p/' || v_p.id);
  end if;
  return v_id;
end;
$$;

create function project.comments_of(p_task uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_t project.tasks;
begin
  select * into v_t from project.tasks where id = p_task;
  if v_t.id is null then raise exception 'not_found'; end if;
  perform project.load(v_t.project_id);
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'at', c.created_at,
                     'by', coalesce(pilot.user_label(c.user_id), ''), 'mine', c.user_id = (select auth.uid()))
                     order by c.created_at) from project.comments c where c.task_id = p_task), '[]'::jsonb);
end;
$$;

create function project.log_time(p_task uuid, p_day date, p_minutes int, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t project.tasks;
  v_id uuid;
begin
  select * into v_t from project.tasks where id = p_task;
  if v_t.id is null then raise exception 'not_found'; end if;
  if not (project.can_manage(project.load(v_t.project_id)) or coalesce(v_t.assignee = (select auth.uid()), false)) then
    raise exception 'forbidden';
  end if;
  if p_minutes is null or p_minutes not between 1 and 1440 or p_day is null or p_day > current_date
     or p_day < current_date - 366 then
    raise exception 'invalid_time';
  end if;
  insert into project.time_logs (org_id, task_id, user_id, day, minutes, note)
  values (v_t.org_id, p_task, (select auth.uid()), p_day, p_minutes, left(coalesce(p_note, ''), 500)) returning id into v_id;
  return v_id;
end;
$$;

create function project.delete_time(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_l project.time_logs;
begin
  select * into v_l from project.time_logs where id = p_id;
  if v_l.id is null then raise exception 'not_found'; end if;
  if v_l.user_id is distinct from (select auth.uid()) and not coalesce(pilot.has_role(v_l.org_id, 'manager'), false) then
    raise exception 'forbidden';
  end if;
  delete from project.time_logs where id = p_id;
end;
$$;

create function project.add_cost(p_project uuid, p_label text, p_amount bigint, p_day date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not project.can_manage(project.load(p_project)) then raise exception 'forbidden'; end if;
  if char_length(btrim(coalesce(p_label, ''))) not between 1 and 200 or p_amount is null or p_amount < 0 then
    raise exception 'invalid_cost';
  end if;
  insert into project.costs (project_id, label, amount_cents, day) values (p_project, btrim(p_label), p_amount, coalesce(p_day, current_date))
  returning id into v_id;
  return v_id;
end;
$$;

-- ── 6. Vues personnelles, rapports, liens ────────────────────────────────
create function project.my_tasks(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(to_jsonb(t) - 'org_id' || jsonb_build_object('project_code', p.code, 'project_name', p.name)
                     order by t.due_date nulls last, t.priority desc)
                     from project.tasks t join project.projects p on p.id = t.project_id
                    where t.org_id = p_org and t.assignee = (select auth.uid()) and t.status <> 'done'), '[]'::jsonb);
end;
$$;

-- Temps saisi sur les projets comparé aux heures pointées (Ra Time).
create function project.utilization(p_org uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  if p_to < p_from or p_to - p_from > 92 then raise exception 'invalid_period'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'label', pilot.user_label(m.user_id),
      'project_min', (select coalesce(sum(l.minutes), 0) from project.time_logs l
                       where l.org_id = p_org and l.user_id = m.user_id and l.day between p_from and p_to),
      'worked_min', coalesce(t.worked_min, 0)) order by pilot.user_label(m.user_id))
    from pilot.memberships m left join timeclock.period_totals(p_org, p_from, p_to) t on t.user_id = m.user_id
   where m.org_id = p_org), '[]'::jsonb);
end;
$$;

-- Affaires gagnées de la personne dans Ra CRM (rattachée à chaque compte).
create function project.my_won_deals(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'amount_cents', d.amount_cents,
      'client', coalesce(nullif(c.company, ''), c.name, ''), 'closed_on', d.closed_on,
      'used', exists (select 1 from project.projects p where p.org_id = p_org and p.crm_deal_id = d.id)) order by d.closed_on desc)
    from crm.deals d left join crm.contacts c on c.id = d.contact_id
   where d.user_id = (select auth.uid()) and d.stage = 'won'), '[]'::jsonb);
end;
$$;

create function project.from_deal(p_org uuid, p_deal uuid, p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d crm.deals;
  v_client text;
  v_id uuid;
begin
  perform pilot.require_role(p_org, 'member');
  select * into v_d from crm.deals where id = p_deal;
  if v_d.id is null or v_d.user_id is distinct from (select auth.uid()) or v_d.stage <> 'won' then raise exception 'not_found'; end if;
  select coalesce(nullif(company, ''), name) into v_client from crm.contacts where id = v_d.contact_id;
  v_id := project.save_project(p_org, null, jsonb_build_object('code', p_code, 'name', v_d.title, 'client_name', coalesce(v_client, ''),
                                'budget_cents', v_d.amount_cents, 'status', 'planning'));
  begin
    update project.projects set crm_deal_id = p_deal where id = v_id;
  exception when unique_violation then raise exception 'already_used';
  end;
  return v_id;
end;
$$;

create function project.stats(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return jsonb_build_object(
    'active', (select count(*) from project.projects where org_id = p_org and status = 'active'),
    'at_risk', (select count(*) from project.projects p where p.org_id = p_org and p.status in ('active', 'planning')
                 and (p.due_date < current_date or exists (select 1 from project.tasks t where t.project_id = p.id
                        and t.status <> 'done' and t.due_date < current_date))),
    'open_tasks', (select count(*) from project.tasks where org_id = p_org and status <> 'done'),
    'late_tasks', (select count(*) from project.tasks where org_id = p_org and status <> 'done' and due_date < current_date),
    'done_30d', (select count(*) from project.tasks where org_id = p_org and completed_at > now() - interval '30 days'),
    'logged_30d_min', (select coalesce(sum(minutes), 0) from project.time_logs where org_id = p_org and day > current_date - 30),
    'workload', coalesce((select jsonb_agg(jsonb_build_object('label', pilot.user_label(a), 'open', n) order by n desc)
                           from (select assignee a, count(*) n from project.tasks where org_id = p_org and status <> 'done'
                                   and assignee is not null group by 1) x), '[]'::jsonb));
end;
$$;

-- ── 7. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema project from public, anon, authenticated;
grant execute on function
  project.save_project(uuid, uuid, jsonb), project.projects_list(uuid), project.project_get(uuid),
  project.save_task(uuid, uuid, jsonb), project.move_task(uuid, text, int), project.delete_task(uuid),
  project.add_dependency(uuid, uuid), project.remove_dependency(uuid, uuid), project.add_comment(uuid, text),
  project.comments_of(uuid), project.log_time(uuid, date, int, text), project.delete_time(uuid),
  project.add_cost(uuid, text, bigint, date), project.my_tasks(uuid), project.utilization(uuid, date, date),
  project.my_won_deals(uuid), project.from_deal(uuid, uuid, text), project.stats(uuid)
to authenticated;
