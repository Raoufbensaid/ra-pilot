/** Appels à la base de Ra Time (espace « timeclock »), pour l'organisation courante. */
import { callRpc, useKitClient, useOrgId } from "@ra/kit";
import type { AbsenceKind, PunchKind } from "@ra/time-core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const S = "timeclock";

export interface MyState {
  today: string;
  state: "off" | "working" | "break";
  worked_min: number;
  break_min: number;
  scheduled_min: number;
  punches: { id: string; kind: PunchKind; at: string; source: "app" | "manual" }[];
}

export interface Day {
  day: string;
  first_in: string | null;
  last_out: string | null;
  worked_min: number;
  break_min: number;
  scheduled_min: number;
  late_min: number;
  absence_min: number;
  absence_kinds: AbsenceKind[];
  open: boolean;
  punch_count: number;
}

export interface WeekRow {
  user_id: string;
  label: string;
  worked_min: number;
  absence_min: number;
  late_min: number;
  scheduled_min: number;
  target_min: number;
  ot_tier1_min: number;
  ot_tier2_min: number;
  timesheet_id: string | null;
  status: "open" | "submitted" | "approved" | "rejected";
  comment: string;
}

export interface Pending {
  id: string;
  user_id: string;
  label: string;
  week_start: string;
  worked_min: number;
  absence_min: number;
  overtime_min: number;
  submitted_at: string;
}

export interface Settings {
  timezone: string;
  daily_target_min: number;
  weekly_target_min: number;
  ot_tier1_limit_min: number;
  ot_tier1_rate: number;
  ot_tier2_rate: number;
  late_tolerance_min: number;
}

export interface ScheduleRow {
  weekday: number;
  start_time: string;
  end_time: string;
  break_min: number;
}

export interface Absence {
  id: string;
  user_id: string;
  label: string;
  day: string;
  kind: AbsenceKind;
  minutes: number;
  note: string;
  source: "time" | "rh";
}

export interface PunchRow {
  id: string;
  kind: PunchKind;
  at: string;
  source: "app" | "manual";
  note: string;
}

export interface Totals {
  user_id: string;
  worked_min: number;
  absence_min: number;
  late_min: number;
  scheduled_min: number;
  late_days: number;
}

function useQ<T>(key: unknown[], fn: string, args: Record<string, unknown>, enabled = true) {
  const client = useKitClient();
  const org = useOrgId();
  return useQuery({
    queryKey: ["time", org, ...key],
    enabled: org !== null && enabled,
    queryFn: () => callRpc<T>(client, S, fn, { p_org: org, ...args }),
  });
}

function useM<A>(fn: string, toArgs: (a: A, org: string | null) => Record<string, unknown>) {
  const client = useKitClient();
  const org = useOrgId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: A) => callRpc<unknown>(client, S, fn, toArgs(a, org)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["time"] }),
  });
}

export const useMyState = () => useQ<MyState>(["state"], "my_state", {});
export const useDays = (user: string | null, from: string, to: string) =>
  useQ<Day[]>(
    ["days", user, from, to],
    "days",
    { p_user: user, p_from: from, p_to: to },
    user !== null,
  );
export const useWeek = (week: string) => useQ<WeekRow[]>(["week", week], "week", { p_week: week });
export const usePending = (enabled: boolean) =>
  useQ<Pending[]>(["pending"], "pending_timesheets", {}, enabled);
export const useSettings = () => useQ<Settings>(["settings"], "get_settings", {});
export const useSchedule = (user: string | null) =>
  useQ<ScheduleRow[]>(["schedule", user], "schedule_of", { p_user: user }, user !== null);
export const useAbsences = (user: string | null, from: string, to: string, enabled = true) =>
  useQ<Absence[]>(
    ["absences", user, from, to],
    "absences_between",
    { p_user: user, p_from: from, p_to: to },
    enabled,
  );
export const usePunches = (user: string | null, from: string, to: string) =>
  useQ<PunchRow[]>(
    ["punches", user, from, to],
    "punches_between",
    { p_user: user, p_from: from, p_to: to },
    user !== null,
  );
export const useTotals = (from: string, to: string, enabled: boolean) =>
  useQ<Totals[]>(["totals", from, to], "period_totals", { p_from: from, p_to: to }, enabled);

export const usePunch = () =>
  useM<PunchKind>("punch", (kind, org) => ({ p_org: org, p_kind: kind, p_note: "" }));
export const useSubmitWeek = () =>
  useM<string>("submit_week", (week, org) => ({ p_org: org, p_week: week }));
export const useDecide = () =>
  useM<{ id: string; approve: boolean; comment: string }>("decide_week", (a) => ({
    p_id: a.id,
    p_approve: a.approve,
    p_comment: a.comment,
  }));
export const useSaveSchedule = () =>
  useM<{
    user: string;
    rows: { weekday: number; start: string; end: string; break_min: number }[];
  }>("save_schedule", (a, org) => ({ p_org: org, p_user: a.user, p_rows: a.rows }));
export const useSaveAbsence = () =>
  useM<{ user: string; day: string; kind: AbsenceKind; minutes: number; note: string }>(
    "save_absence",
    (a, org) => ({
      p_org: org,
      p_user: a.user,
      p_day: a.day,
      p_kind: a.kind,
      p_minutes: a.minutes,
      p_note: a.note,
    }),
  );
export const useDeleteAbsence = () => useM<string>("delete_absence", (id) => ({ p_id: id }));
export const useAddPunch = () =>
  useM<{ user: string; kind: PunchKind; at: string; note: string }>("add_punch", (a, org) => ({
    p_org: org,
    p_user: a.user,
    p_kind: a.kind,
    p_at: a.at,
    p_note: a.note,
  }));
export const useDeletePunch = () => useM<string>("delete_punch", (id) => ({ p_id: id }));
export const useSaveSettings = () =>
  useM<Settings>("save_settings", (p, org) => ({ p_org: org, p: p }));
