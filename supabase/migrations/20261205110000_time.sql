-- Ra Time : pointages, pauses, horaires, absences, feuilles de temps et
-- validation. Données rattachées à une organisation (pilot.organizations).
--
-- Règles (les mêmes que @ra/time-core) :
-- - durées en minutes entières ; un jour = date locale du fuseau de l'organisation ;
-- - séquence d'un jour : in → (break_start → break_end)* → out, puis in à nouveau ;
-- - temps travaillé = présence (in→out) moins les pauses ;
-- - retard = première arrivée − début prévu − tolérance (si positif) ;
-- - heures supplémentaires à la semaine : au-delà de weekly_target_min, d'abord
--   au taux 1 (jusqu'à ot_tier1_limit_min de total), puis au taux 2 ;
-- - un member ne voit que ses propres pointages ; un manager voit toute l'organisation.

-- ── 1. Tables ────────────────────────────────────────────────────────────
create table timeclock.settings (
  org_id uuid primary key references pilot.organizations (id) on delete cascade,
  timezone text not null default 'Europe/Paris' check (char_length(timezone) between 1 and 64),
  daily_target_min int not null default 420 check (daily_target_min between 0 and 1440),
  weekly_target_min int not null default 2100 check (weekly_target_min between 0 and 10080),
  ot_tier1_limit_min int not null default 2580 check (ot_tier1_limit_min between 0 and 10080),
  ot_tier1_rate int not null default 25 check (ot_tier1_rate between 0 and 300),
  ot_tier2_rate int not null default 50 check (ot_tier2_rate between 0 and 300),
  late_tolerance_min int not null default 5 check (late_tolerance_min between 0 and 240),
  updated_at timestamptz not null default now()
);

create table timeclock.schedules (
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  weekday int not null check (weekday between 1 and 7),
  start_time time not null,
  end_time time not null,
  break_min int not null default 0 check (break_min between 0 and 600),
  primary key (org_id, user_id, weekday),
  check (end_time > start_time)
);

create table timeclock.punches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('in', 'out', 'break_start', 'break_end')),
  at timestamptz not null,
  source text not null default 'app' check (source in ('app', 'manual')),
  note text not null default '' check (char_length(note) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index punches_user on timeclock.punches (org_id, user_id, at);

create table timeclock.absences (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('leave', 'sick', 'unpaid', 'training', 'unjustified', 'other')),
  minutes int not null check (minutes between 1 and 1440),
  note text not null default '' check (char_length(note) <= 500),
  source text not null default 'time' check (source in ('time', 'rh')),
  source_id uuid,
  created_at timestamptz not null default now(),
  unique (org_id, user_id, day, kind)
);
create index absences_user on timeclock.absences (org_id, user_id, day);

create table timeclock.timesheets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references pilot.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  worked_min int not null default 0,
  absence_min int not null default 0,
  overtime_min int not null default 0,
  submitted_at timestamptz not null default now(),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  comment text not null default '' check (char_length(comment) <= 1000),
  unique (org_id, user_id, week_start)
);

-- ── 2. Lecture : chacun les siennes, les managers toute l'organisation ───
create policy "settings: membres" on timeclock.settings
  for select to authenticated using (pilot.is_member(org_id));
create policy "schedules: soi ou manager" on timeclock.schedules
  for select to authenticated using (user_id = (select auth.uid()) and pilot.is_member(org_id)
                                     or pilot.has_role(org_id, 'manager'));
create policy "punches: soi ou manager" on timeclock.punches
  for select to authenticated using (user_id = (select auth.uid()) and pilot.is_member(org_id)
                                     or pilot.has_role(org_id, 'manager'));
create policy "absences: soi ou manager" on timeclock.absences
  for select to authenticated using (user_id = (select auth.uid()) and pilot.is_member(org_id)
                                     or pilot.has_role(org_id, 'manager'));
create policy "timesheets: soi ou manager" on timeclock.timesheets
  for select to authenticated using (user_id = (select auth.uid()) and pilot.is_member(org_id)
                                     or pilot.has_role(org_id, 'manager'));
revoke insert, update, delete, truncate on
  timeclock.settings, timeclock.schedules, timeclock.punches, timeclock.absences, timeclock.timesheets
  from anon, authenticated;

-- ── 3. Calculs ───────────────────────────────────────────────────────────
-- Réglages de l'organisation (valeurs par défaut s'il n'y en a pas encore).
create function timeclock.cfg(p_org uuid)
returns timeclock.settings
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s from timeclock.settings s where s.org_id = p_org),
    row(p_org, 'Europe/Paris', 420, 2100, 2580, 25, 50, 5, now())::timeclock.settings);
$$;

-- Lève si l'on ne peut pas lire les heures de cet utilisateur.
create function timeclock.require_view(p_org uuid, p_user uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_user = (select auth.uid()) then
    perform pilot.require_role(p_org, 'member');
  else
    perform pilot.require_role(p_org, 'manager');
    if not pilot.is_member_of(p_org, p_user) then raise exception 'not_found'; end if;
  end if;
end;
$$;

-- Détail jour par jour d'un utilisateur sur une période (au plus 92 jours).
create function timeclock.days(p_org uuid, p_user uuid, p_from date, p_to date)
returns table (day date, first_in timestamptz, last_out timestamptz, worked_min int, break_min int,
               scheduled_min int, late_min int, absence_min int, absence_kinds text[], open boolean,
               punch_count int)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cfg timeclock.settings := timeclock.cfg(p_org);
begin
  perform timeclock.require_view(p_org, p_user);
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92 then
    raise exception 'invalid_period';
  end if;
  return query
  with p as (
    select (x.at at time zone v_cfg.timezone)::date as d, x.kind, x.at,
           lead(x.at) over (partition by (x.at at time zone v_cfg.timezone)::date order by x.at) as next_at
      from timeclock.punches x
     where x.org_id = p_org and x.user_id = p_user
       and (x.at at time zone v_cfg.timezone)::date between p_from and p_to
  ), agg as (
    select p.d,
           min(p.at) filter (where p.kind = 'in') as first_in,
           max(p.at) filter (where p.kind = 'out') as last_out,
           coalesce(sum(extract(epoch from p.next_at - p.at) / 60)
                      filter (where p.kind in ('in', 'break_end') and p.next_at is not null), 0)::int as worked,
           coalesce(sum(extract(epoch from p.next_at - p.at) / 60)
                      filter (where p.kind = 'break_start' and p.next_at is not null), 0)::int as breaks,
           bool_or(p.next_at is null and p.kind <> 'out') as is_open,
           count(*)::int as n
      from p group by p.d
  )
  select g.d::date,
         a.first_in, a.last_out,
         coalesce(a.worked, 0), coalesce(a.breaks, 0),
         coalesce((select (extract(epoch from s.end_time - s.start_time) / 60)::int - s.break_min
                     from timeclock.schedules s
                    where s.org_id = p_org and s.user_id = p_user and s.weekday = extract(isodow from g.d)), 0),
         coalesce((select greatest(0, (extract(epoch from (a.first_in at time zone v_cfg.timezone)::time - s.start_time) / 60)::int
                                    - v_cfg.late_tolerance_min)
                     from timeclock.schedules s
                    where s.org_id = p_org and s.user_id = p_user and s.weekday = extract(isodow from g.d)
                      and a.first_in is not null), 0),
         coalesce((select sum(b.minutes)::int from timeclock.absences b
                    where b.org_id = p_org and b.user_id = p_user and b.day = g.d), 0),
         coalesce((select array_agg(b.kind order by b.kind) from timeclock.absences b
                    where b.org_id = p_org and b.user_id = p_user and b.day = g.d), '{}'),
         coalesce(a.is_open, false),
         coalesce(a.n, 0)
    from generate_series(p_from, p_to, interval '1 day') g(d)
    left join agg a on a.d = g.d::date
   order by g.d;
end;
$$;

-- Heures supplémentaires d'une semaine : (total au taux 1, total au taux 2).
create function timeclock.overtime(p_cfg timeclock.settings, p_worked int)
returns table (tier1_min int, tier2_min int)
language sql
immutable
set search_path = ''
as $$
  select greatest(0, least(p_worked, p_cfg.ot_tier1_limit_min) - p_cfg.weekly_target_min),
         greatest(0, p_worked - greatest(p_cfg.ot_tier1_limit_min, p_cfg.weekly_target_min));
$$;

-- Synthèse d'une semaine par collaborateur (soi, ou toute l'organisation pour un manager).
create function timeclock.week(p_org uuid, p_week date)
returns table (user_id uuid, label text, worked_min int, absence_min int, late_min int,
               scheduled_min int, target_min int, ot_tier1_min int, ot_tier2_min int,
               timesheet_id uuid, status text, comment text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cfg timeclock.settings := timeclock.cfg(p_org);
  v_manager boolean;
begin
  perform pilot.require_role(p_org, 'member');
  if p_week is null or extract(isodow from p_week) <> 1 then raise exception 'invalid_period'; end if;
  v_manager := pilot.has_role(p_org, 'manager');
  return query
  select m.user_id, pilot.user_label(m.user_id), d.worked, d.absence, d.late, d.scheduled,
         v_cfg.weekly_target_min, o.tier1_min, o.tier2_min, t.id, coalesce(t.status, 'open'),
         coalesce(t.comment, '')
    from (select mm.user_id from pilot.memberships mm
           where mm.org_id = p_org and (v_manager or mm.user_id = (select auth.uid()))) m
    cross join lateral (
      select coalesce(sum(x.worked_min), 0)::int as worked, coalesce(sum(x.absence_min), 0)::int as absence,
             coalesce(sum(x.late_min), 0)::int as late, coalesce(sum(x.scheduled_min), 0)::int as scheduled
        from timeclock.days(p_org, m.user_id, p_week, p_week + 6) x
    ) d
    cross join lateral timeclock.overtime(v_cfg, d.worked) o
    left join timeclock.timesheets t on t.org_id = p_org and t.user_id = m.user_id and t.week_start = p_week
   order by pilot.user_label(m.user_id);
end;
$$;

-- Lève si la semaine de ce jour est déjà validée pour cet utilisateur.
create function timeclock.require_unlocked(p_org uuid, p_user uuid, p_day date)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from timeclock.timesheets t
              where t.org_id = p_org and t.user_id = p_user and t.status = 'approved'
                and t.week_start = (date_trunc('week', p_day))::date) then
    raise exception 'week_locked';
  end if;
end;
$$;

-- Un manager ne corrige pas ses propres heures (un admin le peut).
create function timeclock.require_other_or_admin(p_org uuid, p_user uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_user = (select auth.uid()) and not pilot.has_role(p_org, 'admin') then
    raise exception 'self_correction';
  end if;
end;
$$;

-- ── 4. Pointer ───────────────────────────────────────────────────────────
-- État courant de la personne connectée : dernier pointage du jour.
create function timeclock.my_state(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cfg timeclock.settings := timeclock.cfg(p_org);
  v_user uuid := (select auth.uid());
  v_today date;
  v_last text;
  v_day record;
begin
  perform pilot.require_role(p_org, 'member');
  v_today := (now() at time zone v_cfg.timezone)::date;
  select kind into v_last from timeclock.punches
   where org_id = p_org and user_id = v_user and (at at time zone v_cfg.timezone)::date = v_today
   order by at desc limit 1;
  select * into v_day from timeclock.days(p_org, v_user, v_today, v_today);
  return jsonb_build_object(
    'today', v_today,
    'state', case coalesce(v_last, 'out') when 'in' then 'working' when 'break_end' then 'working'
                                          when 'break_start' then 'break' else 'off' end,
    'worked_min', v_day.worked_min,
    'break_min', v_day.break_min,
    'scheduled_min', v_day.scheduled_min,
    'punches', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'at', x.at,
                                                             'source', x.source) order by x.at)
                           from timeclock.punches x
                          where x.org_id = p_org and x.user_id = v_user
                            and (x.at at time zone v_cfg.timezone)::date = v_today), '[]'::jsonb));
end;
$$;

-- Vérifie qu'un pointage suit bien le précédent du même jour.
create function timeclock.check_sequence(p_org uuid, p_user uuid, p_kind text, p_at timestamptz)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cfg timeclock.settings := timeclock.cfg(p_org);
  v_prev text;
  v_next text;
begin
  select kind into v_prev from timeclock.punches
   where org_id = p_org and user_id = p_user and at < p_at
     and (at at time zone v_cfg.timezone)::date = (p_at at time zone v_cfg.timezone)::date
   order by at desc limit 1;
  v_prev := coalesce(v_prev, 'out');
  if not (
    (p_kind = 'in' and v_prev = 'out')
    or (p_kind = 'out' and v_prev in ('in', 'break_end'))
    or (p_kind = 'break_start' and v_prev in ('in', 'break_end'))
    or (p_kind = 'break_end' and v_prev = 'break_start')
  ) then
    raise exception 'invalid_sequence';
  end if;
  -- Un pointage inséré au milieu ne doit pas casser le suivant.
  select kind into v_next from timeclock.punches
   where org_id = p_org and user_id = p_user and at > p_at
     and (at at time zone v_cfg.timezone)::date = (p_at at time zone v_cfg.timezone)::date
   order by at asc limit 1;
  if v_next is not null and not (
    (v_next = 'in' and p_kind = 'out')
    or (v_next = 'out' and p_kind in ('in', 'break_end'))
    or (v_next = 'break_start' and p_kind in ('in', 'break_end'))
    or (v_next = 'break_end' and p_kind = 'break_start')
  ) then
    raise exception 'invalid_sequence';
  end if;
end;
$$;

create function timeclock.punch(p_org uuid, p_kind text, p_note text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  perform pilot.require_role(p_org, 'member');
  if p_kind not in ('in', 'out', 'break_start', 'break_end') then raise exception 'invalid_kind'; end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'invalid_note'; end if;
  -- Un seul pointage à la fois par personne (double clic, deux onglets).
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('timeclock/' || p_org || '/' || v_user, 0));
  if exists (select 1 from timeclock.punches where org_id = p_org and user_id = v_user
                and at > now() - interval '60 seconds') then
    raise exception 'too_soon';
  end if;
  perform timeclock.check_sequence(p_org, v_user, p_kind, now());
  perform timeclock.require_unlocked(p_org, v_user, (now() at time zone (timeclock.cfg(p_org)).timezone)::date);
  insert into timeclock.punches (org_id, user_id, kind, at, source, note, created_by)
  values (p_org, v_user, p_kind, now(), 'app', coalesce(p_note, ''), v_user)
  returning id into v_id;
  perform pilot.emit(p_org, 'time', 'time.' || p_kind, v_user::text,
                     jsonb_build_object('user_id', v_user, 'at', now()));
  return v_id;
end;
$$;

-- Correction par un manager : pointage ajouté à une heure donnée.
create function timeclock.add_punch(p_org uuid, p_user uuid, p_kind text, p_at timestamptz, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform pilot.require_role(p_org, 'manager');
  if not pilot.is_member_of(p_org, p_user) then raise exception 'not_found'; end if;
  perform timeclock.require_other_or_admin(p_org, p_user);
  if p_kind not in ('in', 'out', 'break_start', 'break_end') then raise exception 'invalid_kind'; end if;
  if p_at is null or p_at > now() + interval '5 minutes' or p_at < now() - interval '400 days' then
    raise exception 'invalid_time';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) not between 1 and 500 then raise exception 'note_required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('timeclock/' || p_org || '/' || p_user, 0));
  if exists (select 1 from timeclock.punches where org_id = p_org and user_id = p_user and at = p_at) then
    raise exception 'duplicate_punch';
  end if;
  perform timeclock.check_sequence(p_org, p_user, p_kind, p_at);
  perform timeclock.require_unlocked(p_org, p_user, (p_at at time zone (timeclock.cfg(p_org)).timezone)::date);
  insert into timeclock.punches (org_id, user_id, kind, at, source, note, created_by)
  values (p_org, p_user, p_kind, p_at, 'manual', btrim(p_note), (select auth.uid()))
  returning id into v_id;
  perform pilot.audit(p_org, 'time', 'punch.add', 'punch', v_id::text,
                      jsonb_build_object('user_id', p_user, 'kind', p_kind, 'at', p_at));
  perform pilot.notify(p_org, p_user, 'time', 'punch_corrected', 'Pointage corrigé par un manager',
                       btrim(p_note), '/time/sheet');
  return v_id;
end;
$$;

create function timeclock.delete_punch(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p timeclock.punches;
  v_next text;
  v_prev text;
  v_cfg timeclock.settings;
begin
  select * into v_p from timeclock.punches where id = p_id;
  if v_p.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_p.org_id, 'manager');
  perform timeclock.require_other_or_admin(v_p.org_id, v_p.user_id);
  v_cfg := timeclock.cfg(v_p.org_id);
  perform timeclock.require_unlocked(v_p.org_id, v_p.user_id, (v_p.at at time zone v_cfg.timezone)::date);
  -- Supprimer ne doit pas laisser une séquence impossible (pause sans reprise…).
  select kind into v_prev from timeclock.punches
   where org_id = v_p.org_id and user_id = v_p.user_id and at < v_p.at
     and (at at time zone v_cfg.timezone)::date = (v_p.at at time zone v_cfg.timezone)::date
   order by at desc limit 1;
  select kind into v_next from timeclock.punches
   where org_id = v_p.org_id and user_id = v_p.user_id and at > v_p.at
     and (at at time zone v_cfg.timezone)::date = (v_p.at at time zone v_cfg.timezone)::date
   order by at asc limit 1;
  v_prev := coalesce(v_prev, 'out');
  if v_next is not null and not (
    (v_next = 'in' and v_prev = 'out')
    or (v_next = 'out' and v_prev in ('in', 'break_end'))
    or (v_next = 'break_start' and v_prev in ('in', 'break_end'))
    or (v_next = 'break_end' and v_prev = 'break_start')
  ) then
    raise exception 'invalid_sequence';
  end if;
  delete from timeclock.punches where id = p_id;
  perform pilot.audit(v_p.org_id, 'time', 'punch.delete', 'punch', p_id::text,
                      jsonb_build_object('user_id', v_p.user_id, 'kind', v_p.kind, 'at', v_p.at));
end;
$$;

-- Pointages bruts d'une période (pour la feuille de temps détaillée).
create function timeclock.punches_between(p_org uuid, p_user uuid, p_from date, p_to date)
returns table (id uuid, kind text, at timestamptz, source text, note text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cfg timeclock.settings := timeclock.cfg(p_org);
begin
  perform timeclock.require_view(p_org, p_user);
  if p_to < p_from or p_to - p_from > 92 then raise exception 'invalid_period'; end if;
  return query
  select x.id, x.kind, x.at, x.source, x.note from timeclock.punches x
   where x.org_id = p_org and x.user_id = p_user
     and (x.at at time zone v_cfg.timezone)::date between p_from and p_to
   order by x.at;
end;
$$;

-- ── 5. Feuilles de temps : envoi et validation ───────────────────────────
create function timeclock.submit_week(p_org uuid, p_week date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row record;
  v_id uuid;
begin
  perform pilot.require_role(p_org, 'member');
  if p_week is null or extract(isodow from p_week) <> 1 then raise exception 'invalid_period'; end if;
  -- Une semaine s'envoie à partir de son vendredi.
  if p_week + 4 > (now() at time zone (timeclock.cfg(p_org)).timezone)::date then raise exception 'future_week'; end if;
  if exists (select 1 from timeclock.days(p_org, v_user, p_week, p_week + 6) d where d.open) then
    raise exception 'open_day';
  end if;
  select * into v_row from timeclock.week(p_org, p_week) w where w.user_id = v_user;
  insert into timeclock.timesheets (org_id, user_id, week_start, status, worked_min, absence_min, overtime_min)
  values (p_org, v_user, p_week, 'submitted', v_row.worked_min, v_row.absence_min,
          v_row.ot_tier1_min + v_row.ot_tier2_min)
  on conflict (org_id, user_id, week_start) do update
     set status = 'submitted', worked_min = excluded.worked_min, absence_min = excluded.absence_min,
         overtime_min = excluded.overtime_min, submitted_at = now(), decided_by = null,
         decided_at = null, comment = ''
   where timeclock.timesheets.status <> 'approved'
  returning id into v_id;
  if v_id is null then raise exception 'week_locked'; end if;
  perform pilot.notify_role(p_org, 'manager', 'time', 'timesheet_submitted',
                            pilot.user_label(v_user) || ' a envoyé sa semaine du ' || to_char(p_week, 'DD/MM'),
                            '', '/time/approvals');
  perform pilot.audit(p_org, 'time', 'timesheet.submit', 'timesheet', v_id::text);
  return v_id;
end;
$$;

create function timeclock.decide_week(p_id uuid, p_approve boolean, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t timeclock.timesheets;
begin
  select * into v_t from timeclock.timesheets where id = p_id for update;
  if v_t.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_t.org_id, 'manager');
  if v_t.user_id = (select auth.uid()) and not pilot.has_role(v_t.org_id, 'admin') then
    raise exception 'self_approval';
  end if;
  if v_t.status <> 'submitted' then raise exception 'invalid_state'; end if;
  if not p_approve and char_length(btrim(coalesce(p_comment, ''))) = 0 then
    raise exception 'comment_required';
  end if;
  if char_length(coalesce(p_comment, '')) > 1000 then raise exception 'invalid_comment'; end if;
  update timeclock.timesheets
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = (select auth.uid()), decided_at = now(), comment = btrim(coalesce(p_comment, ''))
   where id = p_id;
  perform pilot.notify(v_t.org_id, v_t.user_id, 'time',
                       case when p_approve then 'timesheet_approved' else 'timesheet_rejected' end,
                       case when p_approve then 'Semaine du ' || to_char(v_t.week_start, 'DD/MM') || ' validée'
                            else 'Semaine du ' || to_char(v_t.week_start, 'DD/MM') || ' à revoir' end,
                       btrim(coalesce(p_comment, '')), '/time/sheet');
  perform pilot.audit(v_t.org_id, 'time', case when p_approve then 'timesheet.approve' else 'timesheet.reject' end,
                      'timesheet', p_id::text);
  if p_approve then
    perform pilot.emit(v_t.org_id, 'time', 'time.week_approved', p_id::text,
                       jsonb_build_object('user_id', v_t.user_id, 'week_start', v_t.week_start,
                                          'worked_min', v_t.worked_min, 'overtime_min', v_t.overtime_min));
  end if;
end;
$$;

create function timeclock.pending_timesheets(p_org uuid)
returns table (id uuid, user_id uuid, label text, week_start date, worked_min int, absence_min int,
               overtime_min int, submitted_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  return query
  select t.id, t.user_id, pilot.user_label(t.user_id), t.week_start, t.worked_min, t.absence_min,
         t.overtime_min, t.submitted_at
    from timeclock.timesheets t
   where t.org_id = p_org and t.status = 'submitted'
   order by t.submitted_at;
end;
$$;

-- ── 6. Horaires, absences, réglages ──────────────────────────────────────
-- Remplace les horaires d'un collaborateur : [{weekday, start, end, break_min}].
create function timeclock.save_schedule(p_org uuid, p_user uuid, p_rows jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
begin
  perform pilot.require_role(p_org, 'manager');
  if not pilot.is_member_of(p_org, p_user) then raise exception 'not_found'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 7 then raise exception 'invalid_schedule'; end if;
  delete from timeclock.schedules where org_id = p_org and user_id = p_user;
  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      insert into timeclock.schedules (org_id, user_id, weekday, start_time, end_time, break_min)
      values (p_org, p_user, (r ->> 'weekday')::int, (r ->> 'start')::time, (r ->> 'end')::time,
              coalesce((r ->> 'break_min')::int, 0));
    exception when others then
      raise exception 'invalid_schedule';
    end;
  end loop;
  perform pilot.audit(p_org, 'time', 'schedule.save', 'user', p_user::text, jsonb_build_object('rows', p_rows));
end;
$$;

create function timeclock.schedule_of(p_org uuid, p_user uuid)
returns table (weekday int, start_time time, end_time time, break_min int)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform timeclock.require_view(p_org, p_user);
  return query select s.weekday, s.start_time, s.end_time, s.break_min from timeclock.schedules s
                where s.org_id = p_org and s.user_id = p_user order by s.weekday;
end;
$$;

create function timeclock.save_absence(p_org uuid, p_user uuid, p_day date, p_kind text, p_minutes int,
                                       p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform pilot.require_role(p_org, 'manager');
  if not pilot.is_member_of(p_org, p_user) then raise exception 'not_found'; end if;
  if p_kind not in ('leave', 'sick', 'unpaid', 'training', 'unjustified', 'other') then raise exception 'invalid_kind'; end if;
  if p_minutes is null or p_minutes not between 1 and 1440 then raise exception 'invalid_minutes'; end if;
  if p_day is null or abs(p_day - current_date) > 400 then raise exception 'invalid_day'; end if;
  perform timeclock.require_other_or_admin(p_org, p_user);
  perform timeclock.require_unlocked(p_org, p_user, p_day);
  insert into timeclock.absences (org_id, user_id, day, kind, minutes, note)
  values (p_org, p_user, p_day, p_kind, p_minutes, left(coalesce(p_note, ''), 500))
  on conflict (org_id, user_id, day, kind) do update set minutes = excluded.minutes, note = excluded.note
   where timeclock.absences.source <> 'rh'
  returning id into v_id;
  if v_id is null then raise exception 'managed_by_rh'; end if;
  perform pilot.audit(p_org, 'time', 'absence.save', 'absence', v_id::text,
                      jsonb_build_object('user_id', p_user, 'day', p_day, 'kind', p_kind, 'minutes', p_minutes));
  return v_id;
end;
$$;

create function timeclock.delete_absence(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a timeclock.absences;
begin
  select * into v_a from timeclock.absences where id = p_id;
  if v_a.id is null then raise exception 'not_found'; end if;
  perform pilot.require_role(v_a.org_id, 'manager');
  if v_a.source = 'rh' then raise exception 'managed_by_rh'; end if;
  perform timeclock.require_other_or_admin(v_a.org_id, v_a.user_id);
  perform timeclock.require_unlocked(v_a.org_id, v_a.user_id, v_a.day);
  delete from timeclock.absences where id = p_id;
  perform pilot.audit(v_a.org_id, 'time', 'absence.delete', 'absence', p_id::text);
end;
$$;

create function timeclock.absences_between(p_org uuid, p_user uuid, p_from date, p_to date)
returns table (id uuid, user_id uuid, label text, day date, kind text, minutes int, note text, source text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_user is null then perform pilot.require_role(p_org, 'manager');
  else perform timeclock.require_view(p_org, p_user); end if;
  if p_to < p_from or p_to - p_from > 370 then raise exception 'invalid_period'; end if;
  return query
  select a.id, a.user_id, pilot.user_label(a.user_id), a.day, a.kind, a.minutes, a.note, a.source
    from timeclock.absences a
   where a.org_id = p_org and (p_user is null or a.user_id = p_user) and a.day between p_from and p_to
   order by a.day, pilot.user_label(a.user_id);
end;
$$;

create function timeclock.get_settings(p_org uuid)
returns timeclock.settings
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'member');
  return timeclock.cfg(p_org);
end;
$$;

create function timeclock.save_settings(p_org uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'admin');
  begin
    insert into timeclock.settings (org_id, timezone, daily_target_min, weekly_target_min, ot_tier1_limit_min,
                                    ot_tier1_rate, ot_tier2_rate, late_tolerance_min)
    values (p_org, coalesce(p ->> 'timezone', 'Europe/Paris'), (p ->> 'daily_target_min')::int,
            (p ->> 'weekly_target_min')::int, (p ->> 'ot_tier1_limit_min')::int, (p ->> 'ot_tier1_rate')::int,
            (p ->> 'ot_tier2_rate')::int, (p ->> 'late_tolerance_min')::int)
    on conflict (org_id) do update set
      timezone = excluded.timezone, daily_target_min = excluded.daily_target_min,
      weekly_target_min = excluded.weekly_target_min, ot_tier1_limit_min = excluded.ot_tier1_limit_min,
      ot_tier1_rate = excluded.ot_tier1_rate, ot_tier2_rate = excluded.ot_tier2_rate,
      late_tolerance_min = excluded.late_tolerance_min, updated_at = now();
  exception when others then
    raise exception 'invalid_settings';
  end;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p ->> 'timezone') then
    raise exception 'invalid_settings';
  end if;
  perform pilot.audit(p_org, 'time', 'settings.save', 'settings', p_org::text, p);
end;
$$;

-- ── 7. Passerelle : synthèse d'une période pour Ra Analytics et Ra Planning ─
create function timeclock.period_totals(p_org uuid, p_from date, p_to date)
returns table (user_id uuid, worked_min int, absence_min int, late_min int, scheduled_min int, late_days int)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform pilot.require_role(p_org, 'manager');
  if p_to < p_from or p_to - p_from > 92 then raise exception 'invalid_period'; end if;
  return query
  select m.user_id, coalesce(sum(d.worked_min), 0)::int, coalesce(sum(d.absence_min), 0)::int,
         coalesce(sum(d.late_min), 0)::int, coalesce(sum(d.scheduled_min), 0)::int,
         (count(*) filter (where d.late_min > 0))::int
    from pilot.memberships m
    cross join lateral timeclock.days(p_org, m.user_id, p_from, p_to) d
   where m.org_id = p_org
   group by m.user_id;
end;
$$;

-- ── 8. Droits ────────────────────────────────────────────────────────────
revoke execute on all functions in schema timeclock from public, anon, authenticated;
grant execute on function
  timeclock.days(uuid, uuid, date, date), timeclock.week(uuid, date), timeclock.my_state(uuid),
  timeclock.punch(uuid, text, text), timeclock.add_punch(uuid, uuid, text, timestamptz, text),
  timeclock.delete_punch(uuid), timeclock.punches_between(uuid, uuid, date, date),
  timeclock.submit_week(uuid, date), timeclock.decide_week(uuid, boolean, text),
  timeclock.pending_timesheets(uuid), timeclock.save_schedule(uuid, uuid, jsonb),
  timeclock.schedule_of(uuid, uuid), timeclock.save_absence(uuid, uuid, date, text, int, text),
  timeclock.delete_absence(uuid), timeclock.absences_between(uuid, uuid, date, date),
  timeclock.get_settings(uuid), timeclock.save_settings(uuid, jsonb),
  timeclock.period_totals(uuid, date, date)
to authenticated;
