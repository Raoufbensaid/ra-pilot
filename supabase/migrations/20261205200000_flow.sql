-- Ra Flow : automatisations entre les apps.
-- Un flux = un déclencheur (événement d'une app, « manual » ou « daily »),
-- des conditions (toutes vraies) et jusqu'à 20 étapes : prévenir, attendre,
-- demander une validation, créer une tâche (Ra Project), créer une demande
-- (Ra Support), noter dans l'historique.
--
-- Garanties :
-- - un même événement ne lance jamais deux fois le même flux (idempotence) ;
-- - les actions d'un flux ne relancent pas de flux (pas de boucle) ;
-- - une erreur de flux n'annule jamais l'opération de l'app qui l'a déclenché ;
-- - toutes les actions restent dans l'organisation du flux ;
-- - sans tâche planifiée payante : les attentes reprennent à chaque événement
--   de l'organisation et à chaque ouverture de Ra Flow ou Ra Pilot (flow.tick).

-- ── 1. Tables ────────────────────────────────────────────────────────────
create table flow.workflows (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  trigger text not null check (trigger ~ '^(manual|daily|[a-z_]+\.[a-z_]+)$'),
  conditions jsonb not null default '[]'::jsonb,
  actions jsonb not null,
  active boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workflows_trigger on flow.workflows (org_id, trigger) where active;

create table flow.runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  workflow_id uuid not null references flow.workflows (id) on delete cascade,
  event_key text not null check (char_length(event_key) <= 100),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'running'
    check (status in ('running', 'waiting', 'approval', 'done', 'failed', 'rejected', 'skipped')),
  step int not null default 0,
  resume_at timestamptz,
  error text not null default '',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (workflow_id, event_key)
);
create index runs_org on flow.runs (org_id, started_at desc);
create index runs_due on flow.runs (org_id, resume_at) where status = 'waiting';

create table flow.run_logs (
  id bigint generated always as identity primary key,
  run_id uuid not null references flow.runs (id) on delete cascade,
  step int not null,
  message text not null check (char_length(message) <= 1000),
  at timestamptz not null default now()
);
create index run_logs_run on flow.run_logs (run_id, id);

create table flow.approvals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  run_id uuid not null references flow.runs (id) on delete cascade,
  step int not null,
  role text not null check (role in ('manager', 'admin')),
  title text not null check (char_length(title) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (run_id, step)
);

create policy "workflows: managers" on flow.workflows for select to authenticated using (pilot.has_role(org_id, 'manager'));
create policy "runs: managers" on flow.runs for select to authenticated using (pilot.has_role(org_id, 'manager'));
create policy "approvals: valideurs" on flow.approvals for select to authenticated using (pilot.has_role(org_id, role));
revoke all on flow.run_logs from anon, authenticated;
revoke insert, update, delete, truncate on flow.workflows, flow.runs, flow.approvals from anon, authenticated;
revoke select on flow.workflows, flow.runs, flow.approvals from anon;

-- ── 2. Règles (mêmes que @ra/flow-core) ──────────────────────────────────
create function flow.valid_actions(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) between 1 and 20 and not exists (
    select 1 from jsonb_array_elements(p) a
     where not coalesce(case a ->> 'type'
       when 'notify' then char_length(btrim(coalesce(a ->> 'title', ''))) between 1 and 200
         and ((a ->> 'to') ~ '^role:(member|manager|admin)$' or (a ->> 'to') = 'actor'
              or (a ->> 'to') ~* '^user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
       when 'wait' then jsonb_typeof(a -> 'minutes') = 'number' and (a ->> 'minutes')::numeric between 1 and 43200
         and (a ->> 'minutes')::numeric = trunc((a ->> 'minutes')::numeric)
       when 'approval' then (a ->> 'role') in ('manager', 'admin') and char_length(btrim(coalesce(a ->> 'title', ''))) between 1 and 200
       when 'create_task' then (a ->> 'project_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         and char_length(btrim(coalesce(a ->> 'title', ''))) between 1 and 300
         and (a ->> 'assignee' is null or (a ->> 'assignee') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
       when 'create_ticket' then char_length(btrim(coalesce(a ->> 'subject', ''))) between 1 and 300
         and char_length(btrim(coalesce(a ->> 'body', ''))) between 1 and 5000
         and coalesce(a ->> 'priority', 'normal') in ('low', 'normal', 'high', 'urgent')
       when 'log' then char_length(btrim(coalesce(a ->> 'message', ''))) between 1 and 500
       else false end, false));
$$;

create function flow.valid_conditions(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 10 and not exists (
    select 1 from jsonb_array_elements(p) c
     where not (coalesce(c ->> 'field', '') ~ '^[a-z_]{1,40}$'
                and coalesce(c ->> 'op', '') in ('eq', 'neq', 'gt', 'lt', 'contains', 'in')
                and jsonb_typeof(c -> 'value') = 'string' and char_length(c ->> 'value') <= 200));
$$;

create function flow.matches(p_conditions jsonb, p_payload jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  c jsonb;
  v text;
  n1 numeric;
  n2 numeric;
begin
  for c in select * from jsonb_array_elements(coalesce(p_conditions, '[]'::jsonb)) loop
    if p_payload -> (c ->> 'field') is null or jsonb_typeof(p_payload -> (c ->> 'field')) = 'null' then return false; end if;
    v := case when jsonb_typeof(p_payload -> (c ->> 'field')) = 'string' then p_payload ->> (c ->> 'field')
              else (p_payload -> (c ->> 'field'))::text end;
    case c ->> 'op'
      when 'eq' then if v <> c ->> 'value' then return false; end if;
      when 'neq' then if v = c ->> 'value' then return false; end if;
      when 'contains' then if strpos(lower(v), lower(c ->> 'value')) = 0 then return false; end if;
      when 'in' then
        if not exists (select 1 from unnest(string_to_array(c ->> 'value', ',')) x where btrim(x) = v) then return false; end if;
      when 'gt', 'lt' then
        begin
          n1 := v::numeric;
          n2 := (c ->> 'value')::numeric;
        exception when others then return false;
        end;
        if (c ->> 'op' = 'gt' and not n1 > n2) or (c ->> 'op' = 'lt' and not n1 < n2) then return false; end if;
      else return false;
    end case;
  end loop;
  return true;
end;
$$;

create function flow.render(p_text text, p_payload jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := coalesce(p_text, '');
  k text;
begin
  for k in select distinct m[1] from regexp_matches(v, '\{\{([a-z_]{1,40})\}\}', 'g') m loop
    v := replace(v, '{{' || k || '}}', coalesce(case when jsonb_typeof(p_payload -> k) = 'string' then p_payload ->> k
                                                    else (p_payload -> k)::text end, ''));
  end loop;
  return v;
end;
$$;

-- ── 3. Moteur ────────────────────────────────────────────────────────────
-- Prévient tous les membres du rôle, y compris la personne à l'origine de
-- l'événement (une automatisation n'a pas d'« auteur » à épargner).
create function flow.notify_members(p_org uuid, p_min text, p_kind text, p_title text, p_body text, p_link text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v uuid;
begin
  for v in select user_id from pilot.memberships where org_id = p_org and pilot.role_rank(role) >= pilot.role_rank(p_min) loop
    perform pilot.notify(p_org, v, 'flow', p_kind, p_title, p_body, p_link);
  end loop;
end;
$$;
create function flow.log(p_run uuid, p_step int, p_message text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into flow.run_logs (run_id, step, message) values (p_run, p_step, left(p_message, 1000));
$$;

-- Avance un passage jusqu'à la fin, une attente ou une validation.
create function flow.execute(p_run uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r flow.runs;
  w flow.workflows;
  a jsonb;
  v_ap flow.approvals;
  v_user uuid;
  v_n int := 0;
begin
  select * into r from flow.runs where id = p_run for update;
  if r.id is null or r.status not in ('running', 'waiting', 'approval') then return; end if;
  select * into w from flow.workflows where id = r.workflow_id;
  loop
    v_n := v_n + 1;
    exit when v_n > 25;
    if r.step >= jsonb_array_length(w.actions) then
      update flow.runs set status = 'done', resume_at = null, finished_at = now() where id = r.id;
      perform flow.log(r.id, r.step, 'Terminé.');
      return;
    end if;
    a := w.actions -> r.step;
    case a ->> 'type'
      when 'notify' then
        if (a ->> 'to') like 'role:%' then
          perform flow.notify_members(r.org_id, substr(a ->> 'to', 6), 'flow', flow.render(a ->> 'title', r.payload),
                                      flow.render(coalesce(a ->> 'body', ''), r.payload), '/flow');
        else
          v_user := case when a ->> 'to' = 'actor' then nullif(r.payload ->> '_actor', '')::uuid else substr(a ->> 'to', 6)::uuid end;
          if v_user is not null and pilot.is_member_of(r.org_id, v_user) then
            perform pilot.notify(r.org_id, v_user, 'flow', 'flow', flow.render(a ->> 'title', r.payload),
                                 flow.render(coalesce(a ->> 'body', ''), r.payload), '/flow');
          end if;
        end if;
        perform flow.log(r.id, r.step, 'Notification : ' || flow.render(a ->> 'title', r.payload));
      when 'wait' then
        if r.status = 'waiting' and r.resume_at <= now() then
          update flow.runs set status = 'running', resume_at = null where id = r.id;
          perform flow.log(r.id, r.step, 'Attente terminée.');
        else
          update flow.runs set status = 'waiting', resume_at = now() + make_interval(mins => (a ->> 'minutes')::int) where id = r.id;
          perform flow.log(r.id, r.step, 'Attente de ' || (a ->> 'minutes') || ' min.');
          return;
        end if;
      when 'approval' then
        select * into v_ap from flow.approvals where run_id = r.id and step = r.step;
        if v_ap.id is null then
          insert into flow.approvals (org_id, run_id, step, role, title)
          values (r.org_id, r.id, r.step, a ->> 'role', flow.render(a ->> 'title', r.payload));
          update flow.runs set status = 'approval' where id = r.id;
          perform flow.notify_members(r.org_id, a ->> 'role', 'flow_approval', flow.render(a ->> 'title', r.payload),
                                      w.name, '/flow/approvals');
          perform flow.log(r.id, r.step, 'Validation demandée : ' || flow.render(a ->> 'title', r.payload));
          return;
        elsif v_ap.status = 'pending' then
          return;
        elsif v_ap.status = 'rejected' then
          update flow.runs set status = 'rejected', finished_at = now() where id = r.id;
          perform flow.log(r.id, r.step, 'Refusé : le flux s''arrête.');
          return;
        end if;
        update flow.runs set status = 'running' where id = r.id;
        perform flow.log(r.id, r.step, 'Validé.');
      when 'create_task' then
        if not exists (select 1 from project.projects where id = (a ->> 'project_id')::uuid and org_id = r.org_id) then
          raise exception 'project_not_found';
        end if;
        v_user := nullif(a ->> 'assignee', '')::uuid;
        if v_user is not null and not pilot.is_member_of(r.org_id, v_user) then v_user := null; end if;
        insert into project.tasks (org_id, project_id, title, assignee, due_date, position)
        values (r.org_id, (a ->> 'project_id')::uuid, left(flow.render(a ->> 'title', r.payload), 300), v_user,
                case when a ? 'due_in_days' then current_date + least(greatest((a ->> 'due_in_days')::int, 0), 365) end,
                (select coalesce(max(position), 0) + 1 from project.tasks where project_id = (a ->> 'project_id')::uuid));
        perform flow.log(r.id, r.step, 'Tâche créée : ' || flow.render(a ->> 'title', r.payload));
      when 'create_ticket' then
        perform support.open_ticket(r.org_id, left(flow.render(a ->> 'subject', r.payload), 300),
                                    left(flow.render(a ->> 'body', r.payload), 5000), '', '', 'internal', null,
                                    coalesce(a ->> 'priority', 'normal'), null, null, w.created_by);
        perform flow.log(r.id, r.step, 'Demande créée : ' || flow.render(a ->> 'subject', r.payload));
      when 'log' then
        perform flow.log(r.id, r.step, flow.render(a ->> 'message', r.payload));
      else
        raise exception 'invalid_action';
    end case;
    update flow.runs set step = step + 1 where id = r.id returning * into r;
  end loop;
end;
$$;

-- Lance un flux pour un événement (une seule fois par événement).
create function flow.start(p_workflow uuid, p_key text, p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w flow.workflows;
  v_id uuid;
begin
  select * into w from flow.workflows where id = p_workflow;
  insert into flow.runs (org_id, workflow_id, event_key, payload, status)
  values (w.org_id, w.id, p_key, coalesce(p_payload, '{}'::jsonb),
          case when flow.matches(w.conditions, coalesce(p_payload, '{}'::jsonb)) then 'running' else 'skipped' end)
  on conflict (workflow_id, event_key) do nothing
  returning id into v_id;
  if v_id is null then return null; end if;
  if (select status from flow.runs where id = v_id) = 'skipped' then
    update flow.runs set finished_at = now() where id = v_id;
    perform flow.log(v_id, 0, 'Conditions non remplies : rien à faire.');
    return v_id;
  end if;
  perform flow.safe_execute(v_id);
  return v_id;
end;
$$;

-- Une erreur ne remonte jamais : le passage est marqué en échec.
create function flow.safe_execute(p_run uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_depth text := coalesce(nullif(current_setting('flow.depth', true), ''), '0');
begin
  perform set_config('flow.depth', '1', true);
  begin
    perform flow.execute(p_run);
  exception when others then
    update flow.runs set status = 'failed', error = left(sqlerrm, 500), finished_at = now() where id = p_run;
    perform flow.log(p_run, coalesce((select step from flow.runs where id = p_run), 0), 'Échec : ' || left(sqlerrm, 500));
  end;
  perform set_config('flow.depth', v_depth, true);
end;
$$;

-- Reprend les attentes échues de l'organisation (20 au plus par appel).
create function flow.resume_due(p_org uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v uuid;
  n int := 0;
begin
  for v in select id from flow.runs where org_id = p_org and status = 'waiting' and resume_at <= now()
            order by resume_at limit 20 for update skip locked loop
    perform flow.safe_execute(v);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Déclencheur sur pilot.events : jamais bloquant, jamais en boucle.
create function flow.on_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  w uuid;
begin
  if coalesce(nullif(current_setting('flow.depth', true), ''), '0') <> '0' then return new; end if;
  begin
    for w in select id from flow.workflows where org_id = new.org_id and active and trigger = new.kind loop
      perform flow.start(w, 'event:' || new.id,
                         new.payload || jsonb_build_object('_actor', coalesce(new.actor::text, ''), '_entity_id', new.entity_id));
    end loop;
    perform flow.resume_due(new.org_id);
  exception when others then
    raise warning 'Ra Flow : %', sqlerrm;
  end;
  return new;
end;
$$;

create trigger events_flow after insert on pilot.events for each row execute function flow.on_event();

-- ── 4. Fonctions de l'app ────────────────────────────────────────────────
create function flow.save_workflow(p_org uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  perform pilot.require_role(p_org, 'manager');
  if v_id is not null and not exists (select 1 from flow.workflows where id = v_id and org_id = p_org) then
    raise exception 'not_found';
  end if;
  if char_length(btrim(coalesce(p ->> 'name', ''))) not between 1 and 200
     or coalesce(p ->> 'trigger', '') !~ '^(manual|daily|[a-z_]+\.[a-z_]+)$'
     or not flow.valid_conditions(coalesce(p -> 'conditions', '[]'::jsonb))
     or not flow.valid_actions(p -> 'actions') then
    raise exception 'invalid_workflow';
  end if;
  if v_id is null then
    insert into flow.workflows (org_id, name, description, trigger, conditions, actions, created_by)
    values (p_org, btrim(p ->> 'name'), coalesce(p ->> 'description', ''), p ->> 'trigger',
            coalesce(p -> 'conditions', '[]'::jsonb), p -> 'actions', (select auth.uid()))
    returning id into v_id;
  else
    -- Les passages en cours gardent leur position : on n'autorise la
    -- modification que s'il n'y en a pas.
    if exists (select 1 from flow.runs where workflow_id = v_id and status in ('running', 'waiting', 'approval')) then
      raise exception 'runs_in_progress';
    end if;
    update flow.workflows set name = btrim(p ->> 'name'), description = coalesce(p ->> 'description', ''),
           trigger = p ->> 'trigger', conditions = coalesce(p -> 'conditions', '[]'::jsonb), actions = p -> 'actions',
           updated_at = now()
     where id = v_id;
  end if;
  perform pilot.audit(p_org, 'flow', case when p_id is null then 'flow.create' else 'flow.update' end, 'workflow', v_id::text,
                      jsonb_build_object('name', p ->> 'name', 'trigger', p ->> 'trigger'));
  return v_id;
end;
$$;

create function flow.set_active(p_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select org_id into v_org from flow.workflows where id = p_id;
  if v_org is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_org, 'manager');
  update flow.workflows set active = coalesce(p_active, false), updated_at = now() where id = p_id;
  perform pilot.audit(v_org, 'flow', case when p_active then 'flow.enable' else 'flow.disable' end, 'workflow', p_id::text);
end;
$$;

create function flow.delete_workflow(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select org_id into v_org from flow.workflows where id = p_id;
  if v_org is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_org, 'manager');
  delete from flow.workflows where id = p_id;
  perform pilot.audit(v_org, 'flow', 'flow.delete', 'workflow', p_id::text);
end;
$$;

create function flow.workflows_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  return coalesce((select jsonb_agg(to_jsonb(w) || jsonb_build_object(
      'runs_30d', (select count(*) from flow.runs r where r.workflow_id = w.id and r.started_at > now() - interval '30 days'),
      'failed_30d', (select count(*) from flow.runs r where r.workflow_id = w.id and r.status = 'failed'
                      and r.started_at > now() - interval '30 days'),
      'last_run', (select max(started_at) from flow.runs r where r.workflow_id = w.id)) order by w.active desc, w.name)
    from flow.workflows w where w.org_id = p_org), '[]'::jsonb);
end;
$$;

-- Lancer à la main (ou tester avec des données d'exemple).
create function flow.run_now(p_id uuid, p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select org_id into v_org from flow.workflows where id = p_id;
  if v_org is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_org, 'manager');
  if p_payload is not null and (jsonb_typeof(p_payload) <> 'object' or char_length(p_payload::text) > 5000) then
    raise exception 'invalid_payload';
  end if;
  return flow.start(p_id, 'manual:' || gen_random_uuid(),
                    coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('_actor', (select auth.uid())::text));
end;
$$;

-- Appelé à l'ouverture de Ra Flow et de Ra Pilot : attentes échues, flux quotidiens.
create function flow.tick(p_org uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  w uuid;
  v_started int := 0;
begin
  perform pilot.require_role(p_org, 'member');
  for w in select id from flow.workflows where org_id = p_org and active and trigger = 'daily' loop
    if flow.start(w, 'daily:' || current_date, jsonb_build_object('date', current_date)) is not null then
      v_started := v_started + 1;
    end if;
  end loop;
  return jsonb_build_object('resumed', flow.resume_due(p_org), 'daily', v_started);
end;
$$;

create function flow.runs_list(p_org uuid, p_workflow uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'workflow_id', r.workflow_id, 'workflow', w.name,
      'status', r.status, 'step', r.step, 'steps', jsonb_array_length(w.actions), 'error', r.error,
      'resume_at', r.resume_at, 'started_at', r.started_at, 'finished_at', r.finished_at) order by r.started_at desc)
    from (select * from flow.runs x where x.org_id = p_org and (p_workflow is null or x.workflow_id = p_workflow)
            order by x.started_at desc limit 200) r
    join flow.workflows w on w.id = r.workflow_id), '[]'::jsonb);
end;
$$;

create function flow.run_get(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r flow.runs;
begin
  select * into r from flow.runs where id = p_id;
  if r.id is null or not pilot.has_role(r.org_id, 'manager') then raise exception 'not_found'; end if;
  return to_jsonb(r) || jsonb_build_object(
    'workflow', (select name from flow.workflows where id = r.workflow_id),
    'logs', coalesce((select jsonb_agg(jsonb_build_object('step', l.step, 'message', l.message, 'at', l.at) order by l.id)
                      from flow.run_logs l where l.run_id = r.id), '[]'::jsonb));
end;
$$;

create function flow.approvals_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'role', a.role, 'status', a.status,
      'workflow', w.name, 'created_at', a.created_at, 'decided_by', coalesce(pilot.user_label(a.decided_by), ''),
      'decided_at', a.decided_at) order by a.status = 'pending' desc, a.created_at desc)
    from (select * from flow.approvals x where x.org_id = p_org and pilot.has_role(p_org, x.role)
            order by x.created_at desc limit 100) a
    join flow.runs r on r.id = a.run_id join flow.workflows w on w.id = r.workflow_id), '[]'::jsonb);
end;
$$;

create function flow.decide(p_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v flow.approvals;
begin
  select * into v from flow.approvals where id = p_id for update;
  if v.id is null or not pilot.is_member(v.org_id) then raise exception 'not_found'; end if;
  if not pilot.has_role(v.org_id, v.role) then raise exception 'forbidden'; end if;
  if v.status <> 'pending' then raise exception 'already_decided'; end if;
  update flow.approvals set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = (select auth.uid()), decided_at = now() where id = p_id;
  perform pilot.audit(v.org_id, 'flow', case when p_approve then 'flow.approved' else 'flow.rejected' end, 'approval', p_id::text,
                      jsonb_build_object('title', v.title));
  perform flow.safe_execute(v.run_id);
end;
$$;

create function flow.stats(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return jsonb_build_object(
    'active', (select count(*) from flow.workflows where org_id = p_org and active),
    'runs_30d', (select count(*) from flow.runs where org_id = p_org and status <> 'skipped' and started_at > now() - interval '30 days'),
    'done_30d', (select count(*) from flow.runs where org_id = p_org and status = 'done' and started_at > now() - interval '30 days'),
    'failed_30d', (select count(*) from flow.runs where org_id = p_org and status = 'failed' and started_at > now() - interval '30 days'),
    'waiting', (select count(*) from flow.runs where org_id = p_org and status in ('waiting', 'approval')),
    'pending_approvals', (select count(*) from flow.approvals a where a.org_id = p_org and a.status = 'pending'
                           and pilot.has_role(p_org, a.role)));
end;
$$;

-- ── 5. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema flow from public, anon, authenticated;
grant execute on function
  flow.save_workflow(uuid, uuid, jsonb), flow.set_active(uuid, boolean), flow.delete_workflow(uuid),
  flow.workflows_list(uuid), flow.run_now(uuid, jsonb), flow.tick(uuid), flow.runs_list(uuid, uuid), flow.run_get(uuid),
  flow.approvals_list(uuid), flow.decide(uuid, boolean), flow.stats(uuid)
to authenticated;
