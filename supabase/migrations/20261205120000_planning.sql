-- Ra Planning : créneaux (brouillon puis publiés), indisponibilités, échanges
-- de service, conflits, et comparaison avec les heures pointées dans Ra Time.
--
-- Règles :
-- - un créneau qui finit avant (ou à) son heure de début se termine le lendemain ;
-- - deux créneaux d'une même personne ne se chevauchent jamais (refus) ;
-- - avertissements (sans refus) : indisponibilité, absence (Ra Time / Ra RH),
--   plus de 10 h dans la journée, moins de 11 h de repos entre deux créneaux ;
-- - un member voit les créneaux publiés de l'organisation et les siens ;
--   un manager voit et modifie tout.

-- ── 1. Tables ────────────────────────────────────────────────────────────
create table planning.shifts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  team_id uuid references pilot.teams (id) on delete set null,
  day date not null,
  start_time time not null,
  end_time time not null,
  break_min int not null default 0 check (break_min between 0 and 600),
  label text not null default '' check (char_length(label) <= 80),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index shifts_org_day on planning.shifts (org_id, day);
create index shifts_user on planning.shifts (org_id, user_id, day);

create table planning.unavailabilities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  start_time time,
  end_time time,
  reason text not null default '' check (char_length(reason) <= 300),
  created_at timestamptz not null default now(),
  check ((start_time is null) = (end_time is null)),
  check (start_time is null or end_time > start_time)
);
create index unavailabilities_user on planning.unavailabilities (org_id, user_id, day);

create table planning.swaps (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  shift_id uuid not null references planning.shifts (id) on delete cascade,
  requester uuid not null references auth.users (id) on delete cascade,
  target uuid not null references auth.users (id) on delete cascade,
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'approved', 'refused', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index swaps_org on planning.swaps (org_id, status, created_at desc);
-- Une seule demande active par créneau.
create unique index swaps_active on planning.swaps (shift_id) where status in ('pending', 'accepted');

-- ── 2. Lecture ───────────────────────────────────────────────────────────
create policy "shifts: publiés, les siens, ou manager" on planning.shifts
  for select to authenticated using (
    pilot.has_role(org_id, 'manager')
    or (pilot.is_member(org_id) and (status = 'published' or user_id = (select auth.uid()))));
create policy "unavailabilities: soi ou manager" on planning.unavailabilities
  for select to authenticated using (user_id = (select auth.uid()) and pilot.is_member(org_id)
                                     or pilot.has_role(org_id, 'manager'));
create policy "swaps: concernés ou manager" on planning.swaps
  for select to authenticated using ((requester = (select auth.uid()) or target = (select auth.uid()))
                                     and pilot.is_member(org_id) or pilot.has_role(org_id, 'manager'));
revoke insert, update, delete, truncate on planning.shifts, planning.unavailabilities, planning.swaps
  from anon, authenticated;

-- ── 3. Aides ─────────────────────────────────────────────────────────────
-- Début et fin réels d'un créneau (fin le lendemain si end <= start).
create function planning.span(p_day date, p_start time, p_end time)
returns tstzrange
language sql
immutable
set search_path = ''
as $$
  select tstzrange((p_day + p_start)::timestamp at time zone 'UTC',
                   (case when p_end > p_start then p_day else p_day + 1 end + p_end)::timestamp at time zone 'UTC',
                   '[)');
$$;

create function planning.minutes(p_start time, p_end time, p_break int)
returns int
language sql
immutable
set search_path = ''
as $$
  select greatest(0, (case when p_end > p_start then extract(epoch from p_end - p_start)
                           else extract(epoch from p_end - p_start) + 86400 end / 60)::int - p_break);
$$;

-- Avertissements d'un créneau (sans le refuser).
create function planning.warnings(p_org uuid, p_id uuid, p_user uuid, p_day date, p_start time, p_end time,
                                  p_break int)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_span tstzrange := planning.span(p_day, p_start, p_end);
  v_out jsonb := '[]'::jsonb;
  v_day_total int;
  v_gap interval;
begin
  if p_user is null then return v_out; end if;
  if exists (select 1 from planning.unavailabilities u
              where u.org_id = p_org and u.user_id = p_user and u.day = p_day
                and (u.start_time is null or planning.span(u.day, u.start_time, u.end_time) && v_span)) then
    v_out := v_out || jsonb_build_array('unavailable');
  end if;
  if exists (select 1 from timeclock.absences a
              where a.org_id = p_org and a.user_id = p_user and a.day = p_day) then
    v_out := v_out || jsonb_build_array('absent');
  end if;
  select coalesce(sum(planning.minutes(s.start_time, s.end_time, s.break_min)), 0)
    into v_day_total
    from planning.shifts s
   where s.org_id = p_org and s.user_id = p_user and s.day = p_day and s.id is distinct from p_id;
  if v_day_total + planning.minutes(p_start, p_end, p_break) > 600 then
    v_out := v_out || jsonb_build_array('over_10h');
  end if;
  select min(greatest(lower(planning.span(s.day, s.start_time, s.end_time)) - upper(v_span),
                      lower(v_span) - upper(planning.span(s.day, s.start_time, s.end_time))))
    into v_gap
    from planning.shifts s
   where s.org_id = p_org and s.user_id = p_user and s.id is distinct from p_id
     and s.day between p_day - 1 and p_day + 1
     and not (planning.span(s.day, s.start_time, s.end_time) && v_span);
  if v_gap is not null and v_gap < interval '11 hours' and v_gap > interval '0' then
    v_out := v_out || jsonb_build_array('short_rest');
  end if;
  return v_out;
end;
$$;

-- ── 4. Créneaux ──────────────────────────────────────────────────────────
create function planning.shifts_between(p_org uuid, p_from date, p_to date)
returns table (id uuid, user_id uuid, label_user text, team_id uuid, day date, start_time time, end_time time,
               break_min int, minutes int, label text, note text, status text, warnings jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_manager boolean;
begin
  perform pilot.require_role(p_org, 'member');
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then raise exception 'invalid_period'; end if;
  v_manager := pilot.has_role(p_org, 'manager');
  return query
  select s.id, s.user_id, coalesce(pilot.user_label(s.user_id), ''), s.team_id, s.day, s.start_time, s.end_time,
         s.break_min, planning.minutes(s.start_time, s.end_time, s.break_min), s.label, s.note, s.status,
         case when v_manager or s.user_id = (select auth.uid())
              then planning.warnings(p_org, s.id, s.user_id, s.day, s.start_time, s.end_time, s.break_min)
              else '[]'::jsonb end
    from planning.shifts s
   where s.org_id = p_org and s.day between p_from and p_to
     and (v_manager or s.status = 'published' or s.user_id = (select auth.uid()))
   order by s.day, s.start_time;
end;
$$;

create function planning.save_shift(p_org uuid, p_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_user uuid;
  v_team uuid;
  v_day date;
  v_start time;
  v_end time;
  v_break int;
begin
  perform pilot.require_role(p_org, 'manager');
  begin
    v_user := nullif(p ->> 'user_id', '')::uuid;
    v_team := nullif(p ->> 'team_id', '')::uuid;
    v_day := (p ->> 'day')::date;
    v_start := (p ->> 'start_time')::time;
    v_end := (p ->> 'end_time')::time;
    v_break := coalesce((p ->> 'break_min')::int, 0);
  exception when others then
    raise exception 'invalid_shift';
  end;
  if v_day is null or v_start is null or v_end is null or v_start = v_end
     or abs(v_day - current_date) > 400 or v_break not between 0 and 600 then
    raise exception 'invalid_shift';
  end if;
  if v_user is not null and not pilot.is_member_of(p_org, v_user) then raise exception 'not_member'; end if;
  if v_team is not null and not exists (select 1 from pilot.teams where id = v_team and org_id = p_org) then
    raise exception 'not_found';
  end if;
  if char_length(coalesce(p ->> 'label', '')) > 80 or char_length(coalesce(p ->> 'note', '')) > 500 then
    raise exception 'invalid_shift';
  end if;
  if v_user is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('planning/' || p_org || '/' || v_user, 0));
    if exists (select 1 from planning.shifts s
                where s.org_id = p_org and s.user_id = v_user and s.id is distinct from v_id
                  and s.day between v_day - 1 and v_day + 1
                  and planning.span(s.day, s.start_time, s.end_time) && planning.span(v_day, v_start, v_end)) then
      raise exception 'overlap';
    end if;
  end if;
  if v_id is null then
    insert into planning.shifts (org_id, user_id, team_id, day, start_time, end_time, break_min, label, note, created_by)
    values (p_org, v_user, v_team, v_day, v_start, v_end, v_break, coalesce(p ->> 'label', ''),
            coalesce(p ->> 'note', ''), (select auth.uid()))
    returning id into v_id;
  else
    update planning.shifts
       set user_id = v_user, team_id = v_team, day = v_day, start_time = v_start, end_time = v_end,
           break_min = v_break, label = coalesce(p ->> 'label', ''), note = coalesce(p ->> 'note', ''),
           updated_at = now()
     where id = v_id and org_id = p_org;
    if not found then raise exception 'not_found'; end if;
  end if;
  perform pilot.audit(p_org, 'planning', 'shift.save', 'shift', v_id::text, p);
  return jsonb_build_object('id', v_id,
    'warnings', planning.warnings(p_org, v_id, v_user, v_day, v_start, v_end, v_break));
end;
$$;

create function planning.delete_shift(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s planning.shifts;
begin
  select * into v_s from planning.shifts where id = p_id;
  if v_s.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_s.org_id, 'manager');
  delete from planning.shifts where id = p_id;
  if v_s.status = 'published' and v_s.user_id is not null then
    perform pilot.notify(v_s.org_id, v_s.user_id, 'planning', 'shift_removed',
                         'Créneau du ' || to_char(v_s.day, 'DD/MM') || ' retiré', '', '/planning/mine');
  end if;
  perform pilot.audit(v_s.org_id, 'planning', 'shift.delete', 'shift', p_id::text);
end;
$$;

-- Copie les créneaux d'une semaine vers une autre (en brouillon, sans chevauchement).
create function planning.copy_week(p_org uuid, p_from_week date, p_to_week date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int := 0;
  r planning.shifts;
  v_day date;
begin
  perform pilot.require_role(p_org, 'manager');
  if extract(isodow from p_from_week) <> 1 or extract(isodow from p_to_week) <> 1 or p_from_week = p_to_week then
    raise exception 'invalid_period';
  end if;
  for r in select * from planning.shifts where org_id = p_org and day between p_from_week and p_from_week + 6 loop
    v_day := r.day + (p_to_week - p_from_week);
    if r.user_id is null or not exists (
      select 1 from planning.shifts s
       where s.org_id = p_org and s.user_id = r.user_id and s.day between v_day - 1 and v_day + 1
         and planning.span(s.day, s.start_time, s.end_time) && planning.span(v_day, r.start_time, r.end_time)) then
      insert into planning.shifts (org_id, user_id, team_id, day, start_time, end_time, break_min, label, note, created_by)
      values (p_org, case when pilot.is_member_of(p_org, r.user_id) then r.user_id end, r.team_id, v_day,
              r.start_time, r.end_time, r.break_min, r.label, r.note, (select auth.uid()));
      v_count := v_count + 1;
    end if;
  end loop;
  perform pilot.audit(p_org, 'planning', 'week.copy', 'week', p_to_week::text,
                      jsonb_build_object('from', p_from_week, 'count', v_count));
  return v_count;
end;
$$;

-- Publie les brouillons d'une période : chaque personne concernée est prévenue.
create function planning.publish(p_org uuid, p_from date, p_to date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
  r record;
begin
  perform pilot.require_role(p_org, 'manager');
  if p_to < p_from or p_to - p_from > 62 then raise exception 'invalid_period'; end if;
  for r in select distinct user_id from planning.shifts
            where org_id = p_org and day between p_from and p_to and status = 'draft' and user_id is not null loop
    perform pilot.notify(p_org, r.user_id, 'planning', 'planning_published',
                         'Ton planning du ' || to_char(p_from, 'DD/MM') || ' au ' || to_char(p_to, 'DD/MM') || ' est publié',
                         '', '/planning/mine');
  end loop;
  update planning.shifts set status = 'published', updated_at = now()
   where org_id = p_org and day between p_from and p_to and status = 'draft';
  get diagnostics v_count = row_count;
  perform pilot.audit(p_org, 'planning', 'planning.publish', 'period', p_from::text,
                      jsonb_build_object('to', p_to, 'count', v_count));
  perform pilot.emit(p_org, 'planning', 'planning.published', p_from::text,
                     jsonb_build_object('from', p_from, 'to', p_to, 'count', v_count));
  return v_count;
end;
$$;

-- ── 5. Indisponibilités ──────────────────────────────────────────────────
create function planning.save_unavailability(p_org uuid, p_user uuid, p_day date, p_start time, p_end time,
                                             p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_user uuid := coalesce(p_user, (select auth.uid()));
begin
  if v_user = (select auth.uid()) then perform pilot.require_role(p_org, 'member');
  else
    perform pilot.require_role(p_org, 'manager');
    if not pilot.is_member_of(p_org, v_user) then raise exception 'not_member'; end if;
  end if;
  if p_day is null or abs(p_day - current_date) > 400 then raise exception 'invalid_day'; end if;
  if (p_start is null) <> (p_end is null) or (p_start is not null and p_end <= p_start) then
    raise exception 'invalid_time';
  end if;
  if char_length(coalesce(p_reason, '')) > 300 then raise exception 'invalid_reason'; end if;
  insert into planning.unavailabilities (org_id, user_id, day, start_time, end_time, reason)
  values (p_org, v_user, p_day, p_start, p_end, coalesce(p_reason, ''))
  returning id into v_id;
  return v_id;
end;
$$;

create function planning.delete_unavailability(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_u planning.unavailabilities;
begin
  select * into v_u from planning.unavailabilities where id = p_id;
  if v_u.id is null then raise exception 'not_found'; end if;
  if v_u.user_id = (select auth.uid()) then perform pilot.require_role(v_u.org_id, 'member');
  else perform pilot.require_role(v_u.org_id, 'manager'); end if;
  delete from planning.unavailabilities where id = p_id;
end;
$$;

create function planning.unavailabilities_between(p_org uuid, p_from date, p_to date)
returns table (id uuid, user_id uuid, label_user text, day date, start_time time, end_time time, reason text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_manager boolean;
begin
  perform pilot.require_role(p_org, 'member');
  if p_to < p_from or p_to - p_from > 370 then raise exception 'invalid_period'; end if;
  v_manager := pilot.has_role(p_org, 'manager');
  return query
  select u.id, u.user_id, pilot.user_label(u.user_id), u.day, u.start_time, u.end_time, u.reason
    from planning.unavailabilities u
   where u.org_id = p_org and u.day between p_from and p_to
     and (v_manager or u.user_id = (select auth.uid()))
   order by u.day, u.start_time nulls first;
end;
$$;

-- ── 6. Échanges de service ───────────────────────────────────────────────
create function planning.request_swap(p_shift uuid, p_target uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s planning.shifts;
  v_id uuid;
begin
  select * into v_s from planning.shifts where id = p_shift;
  if v_s.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_s.org_id, 'member');
  if v_s.user_id is distinct from (select auth.uid()) then raise exception 'forbidden'; end if;
  if v_s.status <> 'published' or v_s.day < current_date then raise exception 'invalid_state'; end if;
  if p_target is null or p_target = (select auth.uid()) or not pilot.is_member_of(v_s.org_id, p_target) then
    raise exception 'not_member';
  end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'invalid_note'; end if;
  begin
    insert into planning.swaps (org_id, shift_id, requester, target, note)
    values (v_s.org_id, p_shift, (select auth.uid()), p_target, coalesce(p_note, ''))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'already_requested';
  end;
  perform pilot.notify(v_s.org_id, p_target, 'planning', 'swap_requested',
                       pilot.user_label((select auth.uid())) || ' te propose son créneau du ' || to_char(v_s.day, 'DD/MM'),
                       coalesce(p_note, ''), '/planning/swaps');
  return v_id;
end;
$$;

-- Réponse du collègue (accepter / refuser), puis décision du manager.
create function planning.respond_swap(p_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_w planning.swaps;
begin
  select * into v_w from planning.swaps where id = p_id for update;
  if v_w.id is null then raise exception 'not_found'; end if;
  if v_w.target is distinct from (select auth.uid()) then raise exception 'forbidden'; end if;
  perform pilot.require_role(v_w.org_id, 'member');
  if v_w.status <> 'pending' then raise exception 'invalid_state'; end if;
  update planning.swaps set status = case when p_accept then 'accepted' else 'refused' end,
         decided_at = case when p_accept then null else now() end
   where id = p_id;
  if p_accept then
    perform pilot.notify_role(v_w.org_id, 'manager', 'planning', 'swap_to_approve',
                              'Échange de créneau à valider', '', '/planning/swaps');
  else
    perform pilot.notify(v_w.org_id, v_w.requester, 'planning', 'swap_refused', 'Échange de créneau refusé', '',
                         '/planning/swaps');
  end if;
end;
$$;

create function planning.decide_swap(p_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_w planning.swaps;
  v_s planning.shifts;
begin
  select * into v_w from planning.swaps where id = p_id for update;
  if v_w.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_w.org_id, 'manager');
  if v_w.status <> 'accepted' then raise exception 'invalid_state'; end if;
  select * into v_s from planning.shifts where id = v_w.shift_id for update;
  if p_approve then
    if v_s.user_id is distinct from v_w.requester then raise exception 'conflict'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('planning/' || v_w.org_id || '/' || v_w.target, 0));
    if exists (select 1 from planning.shifts s
                where s.org_id = v_w.org_id and s.user_id = v_w.target and s.id <> v_s.id
                  and s.day between v_s.day - 1 and v_s.day + 1
                  and planning.span(s.day, s.start_time, s.end_time) && planning.span(v_s.day, v_s.start_time, v_s.end_time)) then
      raise exception 'overlap';
    end if;
    update planning.shifts set user_id = v_w.target, updated_at = now() where id = v_s.id;
  end if;
  update planning.swaps set status = case when p_approve then 'approved' else 'rejected' end, decided_at = now()
   where id = p_id;
  perform pilot.notify(v_w.org_id, v_w.requester, 'planning', 'swap_decided',
                       case when p_approve then 'Échange validé' else 'Échange refusé par le manager' end, '', '/planning/mine');
  perform pilot.notify(v_w.org_id, v_w.target, 'planning', 'swap_decided',
                       case when p_approve then 'Échange validé : le créneau est à toi' else 'Échange refusé par le manager' end,
                       '', '/planning/mine');
  perform pilot.audit(v_w.org_id, 'planning', case when p_approve then 'swap.approve' else 'swap.reject' end,
                      'swap', p_id::text);
end;
$$;

create function planning.cancel_swap(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_w planning.swaps;
begin
  select * into v_w from planning.swaps where id = p_id for update;
  if v_w.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_w.org_id, 'member');
  if v_w.requester is distinct from (select auth.uid()) then raise exception 'forbidden'; end if;
  if v_w.status not in ('pending', 'accepted') then raise exception 'invalid_state'; end if;
  update planning.swaps set status = 'cancelled', decided_at = now() where id = p_id;
end;
$$;

create function planning.swaps_list(p_org uuid)
returns table (id uuid, shift_id uuid, day date, start_time time, end_time time, requester uuid,
               requester_label text, target uuid, target_label text, note text, status text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_manager boolean;
begin
  perform pilot.require_role(p_org, 'member');
  v_manager := pilot.has_role(p_org, 'manager');
  return query
  select w.id, w.shift_id, s.day, s.start_time, s.end_time, w.requester, pilot.user_label(w.requester),
         w.target, pilot.user_label(w.target), w.note, w.status, w.created_at
    from planning.swaps w join planning.shifts s on s.id = w.shift_id
   where w.org_id = p_org
     and (v_manager or w.requester = (select auth.uid()) or w.target = (select auth.uid()))
     and (w.status in ('pending', 'accepted') or w.created_at > now() - interval '60 days')
   order by w.created_at desc limit 200;
end;
$$;

-- ── 7. Prévu / réalisé (Ra Time) ─────────────────────────────────────────
create function planning.vs_actual(p_org uuid, p_from date, p_to date)
returns table (user_id uuid, label_user text, planned_min int, worked_min int, absence_min int)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  if p_to < p_from or p_to - p_from > 62 then raise exception 'invalid_period'; end if;
  return query
  select m.user_id, pilot.user_label(m.user_id),
         coalesce((select sum(planning.minutes(s.start_time, s.end_time, s.break_min))::int from planning.shifts s
                    where s.org_id = p_org and s.user_id = m.user_id and s.status = 'published'
                      and s.day between p_from and p_to), 0),
         coalesce(t.worked_min, 0), coalesce(t.absence_min, 0)
    from pilot.memberships m
    left join timeclock.period_totals(p_org, p_from, p_to) t on t.user_id = m.user_id
   where m.org_id = p_org
   order by pilot.user_label(m.user_id);
end;
$$;

-- ── 8. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema planning from public, anon, authenticated;
grant execute on function
  planning.shifts_between(uuid, date, date), planning.save_shift(uuid, uuid, jsonb), planning.delete_shift(uuid),
  planning.copy_week(uuid, date, date), planning.publish(uuid, date, date),
  planning.save_unavailability(uuid, uuid, date, time, time, text), planning.delete_unavailability(uuid),
  planning.unavailabilities_between(uuid, date, date), planning.request_swap(uuid, uuid, text),
  planning.respond_swap(uuid, boolean), planning.decide_swap(uuid, boolean), planning.cancel_swap(uuid),
  planning.swaps_list(uuid), planning.vs_actual(uuid, date, date)
to authenticated;
