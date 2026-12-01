-- Ra RH : dossiers salariés, contrats, congés (soldes, demandes, validation),
-- entretiens, compétences, formations, arrivées / départs, historique.
--
-- Confidentialité (données personnelles, RGPD) : aucune table n'est lisible
-- directement. Tout passe par des fonctions qui filtrent les champs :
-- - admin / owner (RH) : tout ;
-- - manager : identité professionnelle (nom, poste, service, statut, dates),
--   jamais salaire, adresse, naissance, contact d'urgence ni entretiens ;
-- - salarié : son propre dossier.
-- Ra RH n'est pas un logiciel de paie (aucun bulletin, aucune cotisation).
-- Un congé validé crée les absences correspondantes dans Ra Time (source 'rh').

-- ── 1. Tables ────────────────────────────────────────────────────────────
create table rh.employees (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 80),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 80),
  email text not null default '' check (char_length(email) <= 200),
  phone text not null default '' check (char_length(phone) <= 40),
  birth_date date,
  address text not null default '' check (char_length(address) <= 500),
  emergency_contact text not null default '' check (char_length(emergency_contact) <= 300),
  job_title text not null default '' check (char_length(job_title) <= 120),
  department text not null default '' check (char_length(department) <= 120),
  manager_user_id uuid references auth.users (id) on delete set null,
  hire_date date,
  probation_end date,
  end_date date,
  end_reason text not null default '' check (char_length(end_reason) <= 300),
  status text not null default 'onboarding' check (status in ('onboarding', 'active', 'leaving', 'left')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, user_id)
);
create index employees_org on rh.employees (org_id, last_name);

create table rh.contracts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  employee_id uuid not null references rh.employees (id) on delete cascade,
  kind text not null check (kind in ('cdi', 'cdd', 'interim', 'apprentice', 'intern', 'freelance')),
  start_date date not null,
  end_date date,
  weekly_minutes int not null default 2100 check (weekly_minutes between 0 and 4800),
  gross_monthly_cents bigint check (gross_monthly_cents between 0 and 100000000),
  job_title text not null default '' check (char_length(job_title) <= 120),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index contracts_employee on rh.contracts (employee_id, start_date desc);

create table rh.leave_balances (
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  employee_id uuid not null references rh.employees (id) on delete cascade,
  kind text not null check (kind in ('paid', 'rtt')),
  year int not null check (year between 2000 and 2100),
  allowance_days numeric(5, 1) not null check (allowance_days between 0 and 366),
  primary key (employee_id, kind, year)
);

create table rh.leave_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  employee_id uuid not null references rh.employees (id) on delete cascade,
  kind text not null check (kind in ('paid', 'rtt', 'sick', 'unpaid', 'family', 'other')),
  start_date date not null,
  end_date date not null,
  half_start boolean not null default false,
  half_end boolean not null default false,
  days numeric(5, 1) not null check (days > 0),
  reason text not null default '' check (char_length(reason) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  comment text not null default '' check (char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index leave_requests_org on rh.leave_requests (org_id, status, start_date);

create table rh.reviews (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  employee_id uuid not null references rh.employees (id) on delete cascade,
  kind text not null check (kind in ('annual', 'professional', 'probation', 'other')),
  scheduled_on date not null,
  reviewer_user_id uuid references auth.users (id) on delete set null,
  status text not null default 'planned' check (status in ('planned', 'done', 'cancelled')),
  summary text not null default '' check (char_length(summary) <= 5000),
  objectives text not null default '' check (char_length(objectives) <= 5000),
  updated_at timestamptz not null default now()
);

create table rh.skills (
  employee_id uuid not null references rh.employees (id) on delete cascade,
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  level int not null check (level between 1 and 5),
  primary key (employee_id, name)
);

create table rh.trainings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  employee_id uuid not null references rh.employees (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  provider text not null default '' check (char_length(provider) <= 200),
  start_date date not null,
  end_date date,
  hours numeric(6, 1) not null default 0 check (hours between 0 and 2000),
  cost_cents bigint not null default 0 check (cost_cents between 0 and 100000000),
  status text not null default 'planned' check (status in ('planned', 'done', 'cancelled')),
  created_at timestamptz not null default now()
);

create table rh.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  employee_id uuid not null references rh.employees (id) on delete cascade,
  phase text not null check (phase in ('onboarding', 'offboarding')),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  due_on date,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

-- Aucune lecture directe : tout passe par les fonctions ci-dessous.
revoke all on rh.employees, rh.contracts, rh.leave_balances, rh.leave_requests, rh.reviews,
  rh.skills, rh.trainings, rh.tasks from anon, authenticated;

-- ── 2. Aides ─────────────────────────────────────────────────────────────
create function rh.easter(p_year int)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  a int := p_year % 19; b int := p_year / 100; c int := p_year % 100; d int := b / 4; e int := b % 4;
  f int := (b + 8) / 25; g int := (b - f + 1) / 3; h int := (19 * a + b - d - g + 15) % 30;
  i int := c / 4; k int := c % 4; l int := (32 + 2 * e + 2 * i - h - k) % 7; m int := (a + 11 * h + 22 * l) / 451;
begin
  return make_date(p_year, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
end;
$$;

create function rh.is_holiday(p_day date)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select to_char(p_day, 'MM-DD') in ('01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25')
      or p_day in (rh.easter(extract(year from p_day)::int) + 1, rh.easter(extract(year from p_day)::int) + 39,
                   rh.easter(extract(year from p_day)::int) + 50);
$$;

-- Jours ouvrés (lundi → vendredi hors fériés), demi-journées comprises.
create function rh.working_days(p_start date, p_end date, p_half_start boolean, p_half_end boolean)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select coalesce(sum(case when g.d = p_start and p_half_start then 0.5
                           when g.d = p_end and p_half_end and p_end <> p_start then 0.5
                           else 1 end), 0)
    from generate_series(p_start, p_end, interval '1 day') g(d)
   where extract(isodow from g.d) < 6 and not rh.is_holiday(g.d::date);
$$;

-- Vrai si la personne connectée est l'admin RH, ou le salarié lui-même.
create function rh.can_see_private(p_employee rh.employees)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select pilot.has_role(p_employee.org_id, 'admin')
      or (p_employee.user_id = (select auth.uid()) and pilot.is_member(p_employee.org_id));
$$;

create function rh.load(p_id uuid)
returns rh.employees
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_e rh.employees;
begin
  select * into v_e from rh.employees where id = p_id;
  if v_e.id is null then raise exception 'not_found'; end if;
  if not (pilot.has_role(v_e.org_id, 'manager') or (v_e.user_id = (select auth.uid()) and pilot.is_member(v_e.org_id))) then
    raise exception 'not_found';
  end if;
  return v_e;
end;
$$;

create function rh.employee_json(v_e rh.employees)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', v_e.id, 'user_id', v_e.user_id, 'first_name', v_e.first_name, 'last_name', v_e.last_name,
    'job_title', v_e.job_title, 'department', v_e.department, 'manager_user_id', v_e.manager_user_id,
    'manager_label', coalesce(pilot.user_label(v_e.manager_user_id), ''), 'hire_date', v_e.hire_date,
    'probation_end', v_e.probation_end, 'end_date', v_e.end_date, 'status', v_e.status,
    'private', rh.can_see_private(v_e))
  || case when rh.can_see_private(v_e) then jsonb_build_object(
    'email', v_e.email, 'phone', v_e.phone, 'birth_date', v_e.birth_date, 'address', v_e.address,
    'emergency_contact', v_e.emergency_contact, 'end_reason', v_e.end_reason) else '{}'::jsonb end;
$$;

-- ── 3. Salariés ──────────────────────────────────────────────────────────
create function rh.employees_list(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'user_id', e.user_id, 'first_name', e.first_name, 'last_name', e.last_name,
      'job_title', e.job_title, 'department', e.department, 'status', e.status, 'hire_date', e.hire_date,
      'probation_end', e.probation_end, 'manager_label', coalesce(pilot.user_label(e.manager_user_id), ''))
      order by e.last_name, e.first_name)
      from rh.employees e
     where e.org_id = p_org
       and (pilot.has_role(p_org, 'manager') or e.user_id = (select auth.uid()))), '[]'::jsonb);
end;
$$;

create function rh.employee_get(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return rh.employee_json(rh.load(p_id));
end;
$$;

create function rh.my_employee(p_org uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from rh.employees where org_id = p_org and user_id = (select auth.uid());
$$;

create function rh.save_employee(p_org uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_user uuid;
  v_manager uuid;
begin
  perform pilot.require_role(p_org, 'admin');
  begin
    v_user := nullif(p ->> 'user_id', '')::uuid;
    v_manager := nullif(p ->> 'manager_user_id', '')::uuid;
  exception when others then raise exception 'invalid_employee';
  end;
  if v_user is not null and not pilot.is_member_of(p_org, v_user) then raise exception 'not_member'; end if;
  if v_manager is not null and not pilot.is_member_of(p_org, v_manager) then raise exception 'not_member'; end if;
  begin
    if v_id is null then
      insert into rh.employees (org_id, user_id, first_name, last_name, email, phone, birth_date, address,
                                emergency_contact, job_title, department, manager_user_id, hire_date, probation_end, status)
      values (p_org, v_user, btrim(p ->> 'first_name'), btrim(p ->> 'last_name'), coalesce(p ->> 'email', ''),
              coalesce(p ->> 'phone', ''), nullif(p ->> 'birth_date', '')::date, coalesce(p ->> 'address', ''),
              coalesce(p ->> 'emergency_contact', ''), coalesce(p ->> 'job_title', ''), coalesce(p ->> 'department', ''),
              v_manager, nullif(p ->> 'hire_date', '')::date, nullif(p ->> 'probation_end', '')::date,
              coalesce(nullif(p ->> 'status', ''), 'onboarding'))
      returning id into v_id;
    else
      update rh.employees set
        user_id = v_user, first_name = btrim(p ->> 'first_name'), last_name = btrim(p ->> 'last_name'),
        email = coalesce(p ->> 'email', ''), phone = coalesce(p ->> 'phone', ''),
        birth_date = nullif(p ->> 'birth_date', '')::date, address = coalesce(p ->> 'address', ''),
        emergency_contact = coalesce(p ->> 'emergency_contact', ''), job_title = coalesce(p ->> 'job_title', ''),
        department = coalesce(p ->> 'department', ''), manager_user_id = v_manager,
        hire_date = nullif(p ->> 'hire_date', '')::date, probation_end = nullif(p ->> 'probation_end', '')::date,
        status = coalesce(nullif(p ->> 'status', ''), status), updated_at = now()
       where id = v_id and org_id = p_org;
      if not found then raise exception 'not_found'; end if;
    end if;
  exception
    when unique_violation then raise exception 'already_linked';
    when others then
      if sqlerrm = 'not_found' then raise; end if;
      raise exception 'invalid_employee';
  end;
  -- Historique : on trace l'action, jamais le contenu des données personnelles.
  perform pilot.audit(p_org, 'rh', case when p_id is null then 'employee.create' else 'employee.update' end,
                      'employee', v_id::text);
  return v_id;
end;
$$;

-- Départ : date, motif, statut (« leaving » avant la date, « left » ensuite).
create function rh.set_departure(p_id uuid, p_end date, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e rh.employees;
begin
  select * into v_e from rh.employees where id = p_id for update;
  if v_e.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_e.org_id, 'admin');
  if p_end is null or (v_e.hire_date is not null and p_end < v_e.hire_date) then raise exception 'invalid_date'; end if;
  update rh.employees set end_date = p_end, end_reason = left(coalesce(p_reason, ''), 300),
         status = case when p_end <= current_date then 'left' else 'leaving' end, updated_at = now()
   where id = p_id;
  perform pilot.audit(v_e.org_id, 'rh', 'employee.departure', 'employee', p_id::text,
                      jsonb_build_object('end_date', p_end));
  perform pilot.emit(v_e.org_id, 'rh', 'rh.departure', p_id::text, jsonb_build_object('end_date', p_end));
end;
$$;

-- ── 4. Contrats ──────────────────────────────────────────────────────────
create function rh.contracts_of(p_employee uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_e rh.employees := rh.load(p_employee);
begin
  if not rh.can_see_private(v_e) then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(to_jsonb(c) - 'org_id' order by c.start_date desc)
                     from rh.contracts c where c.employee_id = p_employee), '[]'::jsonb);
end;
$$;

create function rh.save_contract(p_employee uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e rh.employees;
  v_id uuid := p_id;
begin
  select * into v_e from rh.employees where id = p_employee;
  if v_e.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_e.org_id, 'admin');
  begin
    if v_id is null then
      insert into rh.contracts (org_id, employee_id, kind, start_date, end_date, weekly_minutes, gross_monthly_cents, job_title, note)
      values (v_e.org_id, p_employee, p ->> 'kind', (p ->> 'start_date')::date, nullif(p ->> 'end_date', '')::date,
              coalesce((p ->> 'weekly_minutes')::int, 2100), nullif(p ->> 'gross_monthly_cents', '')::bigint,
              coalesce(p ->> 'job_title', ''), coalesce(p ->> 'note', ''))
      returning id into v_id;
    else
      update rh.contracts set kind = p ->> 'kind', start_date = (p ->> 'start_date')::date,
             end_date = nullif(p ->> 'end_date', '')::date, weekly_minutes = coalesce((p ->> 'weekly_minutes')::int, 2100),
             gross_monthly_cents = nullif(p ->> 'gross_monthly_cents', '')::bigint,
             job_title = coalesce(p ->> 'job_title', ''), note = coalesce(p ->> 'note', '')
       where id = v_id and employee_id = p_employee;
      if not found then raise exception 'not_found'; end if;
    end if;
  exception when others then
    if sqlerrm = 'not_found' then raise; end if;
    raise exception 'invalid_contract';
  end;
  -- Un CDD doit avoir une fin.
  if (p ->> 'kind') in ('cdd', 'interim', 'intern') and nullif(p ->> 'end_date', '') is null then
    raise exception 'end_required';
  end if;
  perform pilot.audit(v_e.org_id, 'rh', 'contract.save', 'employee', p_employee::text,
                      jsonb_build_object('contract_id', v_id, 'kind', p ->> 'kind'));
  return v_id;
end;
$$;

-- ── 5. Congés ────────────────────────────────────────────────────────────
create function rh.balances(p_employee uuid, p_year int)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_e rh.employees := rh.load(p_employee);
begin
  if not (rh.can_see_private(v_e) or pilot.has_role(v_e.org_id, 'manager')) then raise exception 'forbidden'; end if;
  return (
    select jsonb_agg(jsonb_build_object(
      'kind', k.kind,
      'allowance', coalesce((select b.allowance_days from rh.leave_balances b
                              where b.employee_id = p_employee and b.kind = k.kind and b.year = p_year), 0),
      'taken', coalesce((select sum(r.days) from rh.leave_requests r
                          where r.employee_id = p_employee and r.kind = k.kind and r.status = 'approved'
                            and extract(year from r.start_date) = p_year), 0),
      'pending', coalesce((select sum(r.days) from rh.leave_requests r
                            where r.employee_id = p_employee and r.kind = k.kind and r.status = 'pending'
                              and extract(year from r.start_date) = p_year), 0)))
      from (values ('paid'), ('rtt')) k(kind));
end;
$$;

create function rh.save_balance(p_employee uuid, p_kind text, p_year int, p_days numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e rh.employees;
begin
  select * into v_e from rh.employees where id = p_employee;
  if v_e.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_e.org_id, 'admin');
  if p_kind not in ('paid', 'rtt') or p_year not between 2000 and 2100 or p_days not between 0 and 366 then
    raise exception 'invalid_balance';
  end if;
  insert into rh.leave_balances (org_id, employee_id, kind, year, allowance_days)
  values (v_e.org_id, p_employee, p_kind, p_year, p_days)
  on conflict (employee_id, kind, year) do update set allowance_days = excluded.allowance_days;
  perform pilot.audit(v_e.org_id, 'rh', 'balance.save', 'employee', p_employee::text,
                      jsonb_build_object('kind', p_kind, 'year', p_year, 'days', p_days));
end;
$$;

-- Demande de congé par le salarié lui-même (ou par l'admin RH pour lui).
create function rh.request_leave(p_org uuid, p_employee uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e rh.employees;
  v_start date;
  v_end date;
  v_days numeric;
  v_id uuid;
begin
  perform pilot.require_role(p_org, 'member');
  select * into v_e from rh.employees
   where org_id = p_org and id = coalesce(p_employee, rh.my_employee(p_org));
  if v_e.id is null then raise exception 'no_employee_file'; end if;
  if v_e.user_id is distinct from (select auth.uid()) and not pilot.has_role(p_org, 'admin') then
    raise exception 'forbidden';
  end if;
  begin
    v_start := (p ->> 'start_date')::date;
    v_end := (p ->> 'end_date')::date;
  exception when others then raise exception 'invalid_dates';
  end;
  if v_start is null or v_end is null or v_end < v_start or v_end - v_start > 366
     or (p ->> 'kind') not in ('paid', 'rtt', 'sick', 'unpaid', 'family', 'other') then
    raise exception 'invalid_dates';
  end if;
  v_days := rh.working_days(v_start, v_end, coalesce((p ->> 'half_start')::boolean, false),
                            coalesce((p ->> 'half_end')::boolean, false));
  if v_days <= 0 then raise exception 'no_working_day'; end if;
  if exists (select 1 from rh.leave_requests r where r.employee_id = v_e.id and r.status in ('pending', 'approved')
                and daterange(r.start_date, r.end_date, '[]') && daterange(v_start, v_end, '[]')) then
    raise exception 'overlap';
  end if;
  insert into rh.leave_requests (org_id, employee_id, kind, start_date, end_date, half_start, half_end, days, reason)
  values (p_org, v_e.id, p ->> 'kind', v_start, v_end, coalesce((p ->> 'half_start')::boolean, false),
          coalesce((p ->> 'half_end')::boolean, false), v_days, left(coalesce(p ->> 'reason', ''), 1000))
  returning id into v_id;
  if v_e.manager_user_id is not null then
    perform pilot.notify(p_org, v_e.manager_user_id, 'rh', 'leave_requested',
                         v_e.first_name || ' ' || v_e.last_name || ' demande un congé', '', '/rh/leave');
  else
    perform pilot.notify_role(p_org, 'manager', 'rh', 'leave_requested',
                              v_e.first_name || ' ' || v_e.last_name || ' demande un congé', '', '/rh/leave');
  end if;
  perform pilot.audit(p_org, 'rh', 'leave.request', 'employee', v_e.id::text, jsonb_build_object('request_id', v_id));
  return v_id;
end;
$$;

-- Écrit (ou retire) les absences correspondantes dans Ra Time.
create function rh.sync_absences(p_req rh.leave_requests, p_add boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_daily int;
  d date;
  v_min int;
begin
  select user_id into v_user from rh.employees where id = p_req.employee_id;
  delete from timeclock.absences where source = 'rh' and source_id = p_req.id;
  if not p_add or v_user is null then return; end if;
  v_daily := (timeclock.cfg(p_req.org_id)).daily_target_min;
  for d in select g::date from generate_series(p_req.start_date, p_req.end_date, interval '1 day') g
            where extract(isodow from g) < 6 and not rh.is_holiday(g::date) loop
    v_min := case when (d = p_req.start_date and p_req.half_start)
                    or (d = p_req.end_date and p_req.half_end and d <> p_req.start_date)
                  then v_daily / 2 else v_daily end;
    insert into timeclock.absences (org_id, user_id, day, kind, minutes, note, source, source_id)
    values (p_req.org_id, v_user, d,
            case p_req.kind when 'paid' then 'leave' when 'rtt' then 'leave' when 'sick' then 'sick'
                            when 'unpaid' then 'unpaid' else 'other' end,
            greatest(v_min, 1), 'Ra RH', 'rh', p_req.id)
    on conflict (org_id, user_id, day, kind) do update
       set minutes = excluded.minutes, note = excluded.note, source = 'rh', source_id = excluded.source_id;
  end loop;
end;
$$;

create function rh.decide_leave(p_id uuid, p_approve boolean, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r rh.leave_requests;
  v_e rh.employees;
begin
  select * into v_r from rh.leave_requests where id = p_id for update;
  if v_r.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_r.org_id, 'manager');
  select * into v_e from rh.employees where id = v_r.employee_id;
  if v_e.user_id = (select auth.uid()) and not pilot.has_role(v_r.org_id, 'admin') then
    raise exception 'self_approval';
  end if;
  if v_r.status <> 'pending' then raise exception 'invalid_state'; end if;
  if not p_approve and char_length(btrim(coalesce(p_comment, ''))) = 0 then raise exception 'comment_required'; end if;
  update rh.leave_requests set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = (select auth.uid()), decided_at = now(), comment = left(btrim(coalesce(p_comment, '')), 1000)
   where id = p_id
  returning * into v_r;
  if p_approve then perform rh.sync_absences(v_r, true); end if;
  perform pilot.notify(v_r.org_id, v_e.user_id, 'rh', case when p_approve then 'leave_approved' else 'leave_rejected' end,
                       case when p_approve then 'Congé validé' else 'Congé refusé' end,
                       to_char(v_r.start_date, 'DD/MM') || ' → ' || to_char(v_r.end_date, 'DD/MM'), '/rh/leave');
  perform pilot.audit(v_r.org_id, 'rh', case when p_approve then 'leave.approve' else 'leave.reject' end,
                      'employee', v_r.employee_id::text, jsonb_build_object('request_id', p_id));
  if p_approve then
    perform pilot.emit(v_r.org_id, 'rh', 'rh.leave_approved', p_id::text,
                       jsonb_build_object('employee_id', v_r.employee_id, 'start_date', v_r.start_date,
                                          'end_date', v_r.end_date, 'days', v_r.days));
  end if;
end;
$$;

-- Annulation par le salarié (demande en attente, ou congé validé pas encore commencé).
create function rh.cancel_leave(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r rh.leave_requests;
  v_e rh.employees;
begin
  select * into v_r from rh.leave_requests where id = p_id for update;
  if v_r.id is null then raise exception 'not_found'; end if;
  select * into v_e from rh.employees where id = v_r.employee_id;
  if not ((v_e.user_id = (select auth.uid()) and pilot.is_member(v_r.org_id)) or pilot.has_role(v_r.org_id, 'admin')) then
    raise exception 'forbidden';
  end if;
  if v_r.status = 'pending' or (v_r.status = 'approved' and v_r.start_date > current_date) then
    update rh.leave_requests set status = 'cancelled', decided_at = now() where id = p_id returning * into v_r;
    perform rh.sync_absences(v_r, false);
    perform pilot.audit(v_r.org_id, 'rh', 'leave.cancel', 'employee', v_r.employee_id::text,
                        jsonb_build_object('request_id', p_id));
  else
    raise exception 'invalid_state';
  end if;
end;
$$;

create function rh.leave_list(p_org uuid, p_status text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'employee_id', r.employee_id, 'name', e.first_name || ' ' || e.last_name, 'kind', r.kind,
      'start_date', r.start_date, 'end_date', r.end_date, 'half_start', r.half_start, 'half_end', r.half_end,
      'days', r.days, 'reason', r.reason, 'status', r.status, 'comment', r.comment, 'created_at', r.created_at,
      'mine', e.user_id = (select auth.uid()))
      order by r.start_date desc)
      from rh.leave_requests r join rh.employees e on e.id = r.employee_id
     where r.org_id = p_org and (p_status is null or r.status = p_status)
       and (pilot.has_role(p_org, 'manager') or e.user_id = (select auth.uid()))
     limit 500), '[]'::jsonb);
end;
$$;

-- ── 6. Entretiens, compétences, formations, arrivées / départs ───────────
create function rh.reviews_of(p_employee uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_e rh.employees := rh.load(p_employee);
begin
  -- Entretiens : RH, le salarié, ou le manager qui mène l'entretien.
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'kind', r.kind, 'scheduled_on', r.scheduled_on, 'status', r.status,
      'reviewer_label', coalesce(pilot.user_label(r.reviewer_user_id), ''),
      'summary', r.summary, 'objectives', r.objectives) order by r.scheduled_on desc)
    from rh.reviews r
   where r.employee_id = p_employee
     and (rh.can_see_private(v_e) or r.reviewer_user_id = (select auth.uid()))), '[]'::jsonb);
end;
$$;

create function rh.save_review(p_employee uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e rh.employees;
  v_id uuid := p_id;
  v_reviewer uuid;
begin
  select * into v_e from rh.employees where id = p_employee;
  if v_e.id is null then raise exception 'not_found'; end if;
  if v_id is not null then
    select reviewer_user_id into v_reviewer from rh.reviews where id = v_id and employee_id = p_employee;
    if not found then raise exception 'not_found'; end if;
  end if;
  if not (pilot.has_role(v_e.org_id, 'admin')
          or (pilot.has_role(v_e.org_id, 'manager') and v_reviewer = (select auth.uid()))) then
    raise exception 'forbidden';
  end if;
  begin
    v_reviewer := coalesce(nullif(p ->> 'reviewer_user_id', '')::uuid, v_reviewer, (select auth.uid()));
    if not pilot.is_member_of(v_e.org_id, v_reviewer) then raise exception 'not_member'; end if;
    if v_id is null then
      insert into rh.reviews (org_id, employee_id, kind, scheduled_on, reviewer_user_id, status, summary, objectives)
      values (v_e.org_id, p_employee, p ->> 'kind', (p ->> 'scheduled_on')::date, v_reviewer,
              coalesce(nullif(p ->> 'status', ''), 'planned'), coalesce(p ->> 'summary', ''), coalesce(p ->> 'objectives', ''))
      returning id into v_id;
    else
      update rh.reviews set kind = p ->> 'kind', scheduled_on = (p ->> 'scheduled_on')::date,
             reviewer_user_id = v_reviewer, status = coalesce(nullif(p ->> 'status', ''), status),
             summary = coalesce(p ->> 'summary', ''), objectives = coalesce(p ->> 'objectives', ''), updated_at = now()
       where id = v_id;
    end if;
  exception when others then
    if sqlerrm in ('not_member', 'forbidden') then raise; end if;
    raise exception 'invalid_review';
  end;
  perform pilot.notify(v_e.org_id, v_reviewer, 'rh', 'review_planned', 'Entretien prévu', '', '/rh');
  perform pilot.audit(v_e.org_id, 'rh', 'review.save', 'employee', p_employee::text, jsonb_build_object('review_id', v_id));
  return v_id;
end;
$$;

create function rh.skills_of(p_employee uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform rh.load(p_employee);
  return coalesce((select jsonb_agg(jsonb_build_object('name', s.name, 'level', s.level) order by s.level desc, s.name)
                     from rh.skills s where s.employee_id = p_employee), '[]'::jsonb);
end;
$$;

-- Remplace les compétences : [{name, level}] (admin RH ou manager).
create function rh.save_skills(p_employee uuid, p_skills jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e rh.employees;
begin
  select * into v_e from rh.employees where id = p_employee;
  if v_e.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_e.org_id, 'manager');
  if jsonb_typeof(p_skills) <> 'array' or jsonb_array_length(p_skills) > 100 then raise exception 'invalid_skills'; end if;
  delete from rh.skills where employee_id = p_employee;
  begin
    insert into rh.skills (employee_id, org_id, name, level)
    select p_employee, v_e.org_id, btrim(x ->> 'name'), (x ->> 'level')::int from jsonb_array_elements(p_skills) x;
  exception when others then raise exception 'invalid_skills';
  end;
  perform pilot.audit(v_e.org_id, 'rh', 'skills.save', 'employee', p_employee::text);
end;
$$;

create function rh.trainings_of(p_employee uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_e rh.employees := rh.load(p_employee);
  v_private boolean := rh.can_see_private(v_e);
begin
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', t.id, 'title', t.title, 'provider', t.provider, 'start_date', t.start_date, 'end_date', t.end_date,
      'hours', t.hours, 'status', t.status) || case when v_private then jsonb_build_object('cost_cents', t.cost_cents)
                                                     else '{}'::jsonb end order by t.start_date desc)
    from rh.trainings t where t.employee_id = p_employee), '[]'::jsonb);
end;
$$;

create function rh.save_training(p_employee uuid, p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e rh.employees;
  v_id uuid := p_id;
begin
  select * into v_e from rh.employees where id = p_employee;
  if v_e.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_e.org_id, 'admin');
  begin
    if v_id is null then
      insert into rh.trainings (org_id, employee_id, title, provider, start_date, end_date, hours, cost_cents, status)
      values (v_e.org_id, p_employee, btrim(p ->> 'title'), coalesce(p ->> 'provider', ''), (p ->> 'start_date')::date,
              nullif(p ->> 'end_date', '')::date, coalesce((p ->> 'hours')::numeric, 0),
              coalesce((p ->> 'cost_cents')::bigint, 0), coalesce(nullif(p ->> 'status', ''), 'planned'))
      returning id into v_id;
    else
      update rh.trainings set title = btrim(p ->> 'title'), provider = coalesce(p ->> 'provider', ''),
             start_date = (p ->> 'start_date')::date, end_date = nullif(p ->> 'end_date', '')::date,
             hours = coalesce((p ->> 'hours')::numeric, 0), cost_cents = coalesce((p ->> 'cost_cents')::bigint, 0),
             status = coalesce(nullif(p ->> 'status', ''), status)
       where id = v_id and employee_id = p_employee;
      if not found then raise exception 'not_found'; end if;
    end if;
  exception when others then
    if sqlerrm = 'not_found' then raise; end if;
    raise exception 'invalid_training';
  end;
  perform pilot.audit(v_e.org_id, 'rh', 'training.save', 'employee', p_employee::text, jsonb_build_object('training_id', v_id));
  return v_id;
end;
$$;

-- Listes d'arrivée et de départ ; une liste type est créée au premier appel.
create function rh.tasks_of(p_employee uuid, p_phase text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e rh.employees := rh.load(p_employee);
begin
  if p_phase not in ('onboarding', 'offboarding') then raise exception 'invalid_phase'; end if;
  if not pilot.has_role(v_e.org_id, 'manager') and not rh.can_see_private(v_e) then raise exception 'forbidden'; end if;
  if pilot.has_role(v_e.org_id, 'manager')
     and not exists (select 1 from rh.tasks where employee_id = p_employee and phase = p_phase) then
    insert into rh.tasks (org_id, employee_id, phase, title)
    select v_e.org_id, p_employee, p_phase, x from unnest(case p_phase
      when 'onboarding' then array['Contrat signé', 'Déclaration préalable à l''embauche', 'Visite médicale',
                                   'Compte Ra Pilot créé', 'Matériel remis', 'Présentation à l''équipe']
      else array['Lettre de départ reçue', 'Matériel restitué', 'Accès retirés', 'Solde de tout compte',
                 'Certificat de travail', 'Attestation employeur'] end) x;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'due_on', t.due_on,
                                                       'done', t.done_at is not null) order by t.created_at, t.title)
                     from rh.tasks t where t.employee_id = p_employee and t.phase = p_phase), '[]'::jsonb);
end;
$$;

create function rh.toggle_task(p_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t rh.tasks;
begin
  select * into v_t from rh.tasks where id = p_id;
  if v_t.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_t.org_id, 'manager');
  update rh.tasks set done_at = case when p_done then now() end where id = p_id;
end;
$$;

create function rh.add_task(p_employee uuid, p_phase text, p_title text, p_due date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e rh.employees;
  v_id uuid;
begin
  select * into v_e from rh.employees where id = p_employee;
  if v_e.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_e.org_id, 'manager');
  if p_phase not in ('onboarding', 'offboarding') or char_length(btrim(coalesce(p_title, ''))) not between 1 and 200 then
    raise exception 'invalid_task';
  end if;
  insert into rh.tasks (org_id, employee_id, phase, title, due_on)
  values (v_e.org_id, p_employee, p_phase, btrim(p_title), p_due) returning id into v_id;
  return v_id;
end;
$$;

-- ── 7. Historique et tableau de bord ─────────────────────────────────────
create function rh.history(p_employee uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_e rh.employees := rh.load(p_employee);
begin
  perform pilot.require_role(v_e.org_id, 'admin');
  return coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'action', a.action,
                                                       'by', coalesce(pilot.user_label(a.user_id), ''))
                                    order by a.id desc)
                     from pilot.audit_log a
                    where a.org_id = v_e.org_id and a.app = 'rh' and a.entity = 'employee'
                      and a.entity_id = p_employee::text), '[]'::jsonb);
end;
$$;

create function rh.dashboard(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  return jsonb_build_object(
    'headcount', (select count(*) from rh.employees where org_id = p_org and status in ('onboarding', 'active', 'leaving')),
    'onboarding', (select count(*) from rh.employees where org_id = p_org and status = 'onboarding'),
    'leaving', (select count(*) from rh.employees where org_id = p_org and status = 'leaving'),
    'hires_year', (select count(*) from rh.employees where org_id = p_org
                      and extract(year from hire_date) = extract(year from current_date)),
    'exits_year', (select count(*) from rh.employees where org_id = p_org and status = 'left'
                      and extract(year from end_date) = extract(year from current_date)),
    'probation_ending', (select count(*) from rh.employees where org_id = p_org and status in ('onboarding', 'active')
                            and probation_end between current_date and current_date + 30),
    'contracts_ending', (select count(*) from rh.contracts c where c.org_id = p_org
                            and c.end_date between current_date and current_date + 60),
    'pending_leave', (select count(*) from rh.leave_requests where org_id = p_org and status = 'pending'),
    'absent_today', (select count(*) from rh.leave_requests where org_id = p_org and status = 'approved'
                        and current_date between start_date and end_date),
    'leave_days_year', (select coalesce(sum(days), 0) from rh.leave_requests where org_id = p_org
                           and status = 'approved' and extract(year from start_date) = extract(year from current_date)),
    'training_hours_year', (select coalesce(sum(hours), 0) from rh.trainings where org_id = p_org
                               and status = 'done' and extract(year from start_date) = extract(year from current_date)),
    'reviews_planned', (select count(*) from rh.reviews where org_id = p_org and status = 'planned'
                           and scheduled_on <= current_date + 30),
    'by_department', coalesce((select jsonb_agg(jsonb_build_object('department', d, 'count', n) order by n desc)
                                 from (select coalesce(nullif(department, ''), '—') d, count(*) n from rh.employees
                                        where org_id = p_org and status <> 'left' group by 1) x), '[]'::jsonb));
end;
$$;

-- ── 8. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema rh from public, anon, authenticated;
grant execute on function
  rh.employees_list(uuid), rh.employee_get(uuid), rh.my_employee(uuid), rh.save_employee(uuid, uuid, jsonb),
  rh.set_departure(uuid, date, text), rh.contracts_of(uuid), rh.save_contract(uuid, uuid, jsonb),
  rh.balances(uuid, int), rh.save_balance(uuid, text, int, numeric), rh.request_leave(uuid, uuid, jsonb),
  rh.decide_leave(uuid, boolean, text), rh.cancel_leave(uuid), rh.leave_list(uuid, text),
  rh.reviews_of(uuid), rh.save_review(uuid, uuid, jsonb), rh.skills_of(uuid), rh.save_skills(uuid, jsonb),
  rh.trainings_of(uuid), rh.save_training(uuid, uuid, jsonb), rh.tasks_of(uuid, text),
  rh.toggle_task(uuid, boolean), rh.add_task(uuid, text, text, date), rh.history(uuid), rh.dashboard(uuid)
to authenticated;
