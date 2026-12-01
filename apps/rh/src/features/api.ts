/** Appels à la base de Ra RH (espace « rh »), pour l'organisation courante. */
import { callRpc, useKitClient, useOrgId } from "@ra/kit";
import type { ContractKind, EmployeeStatus, LeaveKind, ReviewKind } from "@ra/rh-core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const S = "rh";

export interface EmployeeRow {
  id: string;
  user_id: string | null;
  first_name: string;
  last_name: string;
  job_title: string;
  department: string;
  status: EmployeeStatus;
  hire_date: string | null;
  probation_end: string | null;
  manager_label: string;
}

export interface Employee extends EmployeeRow {
  manager_user_id: string | null;
  end_date: string | null;
  private: boolean;
  email?: string;
  phone?: string;
  birth_date?: string | null;
  address?: string;
  emergency_contact?: string;
  end_reason?: string;
}

export interface Contract {
  id: string;
  kind: ContractKind;
  start_date: string;
  end_date: string | null;
  weekly_minutes: number;
  gross_monthly_cents: number | null;
  job_title: string;
  note: string;
}

export interface Balance {
  kind: "paid" | "rtt";
  allowance: number;
  taken: number;
  pending: number;
}

export interface Leave {
  id: string;
  employee_id: string;
  name: string;
  kind: LeaveKind;
  start_date: string;
  end_date: string;
  half_start: boolean;
  half_end: boolean;
  days: number;
  reason: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  comment: string;
  mine: boolean;
}

export interface Review {
  id: string;
  kind: ReviewKind;
  scheduled_on: string;
  status: "planned" | "done" | "cancelled";
  reviewer_label: string;
  summary: string;
  objectives: string;
}

export interface Training {
  id: string;
  title: string;
  provider: string;
  start_date: string;
  end_date: string | null;
  hours: number;
  status: "planned" | "done" | "cancelled";
  cost_cents?: number;
}

export interface Task {
  id: string;
  title: string;
  due_on: string | null;
  done: boolean;
}

export interface Dashboard {
  headcount: number;
  onboarding: number;
  leaving: number;
  hires_year: number;
  exits_year: number;
  probation_ending: number;
  contracts_ending: number;
  pending_leave: number;
  absent_today: number;
  leave_days_year: number;
  training_hours_year: number;
  reviews_planned: number;
  by_department: { department: string; count: number }[];
}

function useQ<T>(
  key: unknown[],
  fn: string,
  args: Record<string, unknown>,
  enabled = true,
  withOrg = true,
) {
  const client = useKitClient();
  const org = useOrgId();
  return useQuery({
    queryKey: ["rh", org, ...key],
    enabled: org !== null && enabled,
    queryFn: () => callRpc<T>(client, S, fn, withOrg ? { p_org: org, ...args } : args),
  });
}

function useM<A, R = unknown>(
  fn: string,
  toArgs: (a: A, org: string | null) => Record<string, unknown>,
) {
  const client = useKitClient();
  const org = useOrgId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: A) => callRpc<R>(client, S, fn, toArgs(a, org)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["rh"] }),
  });
}

export const useDashboard = (enabled: boolean) =>
  useQ<Dashboard>(["dashboard"], "dashboard", {}, enabled);
export const useEmployees = () => useQ<EmployeeRow[]>(["employees"], "employees_list", {});
export const useMyEmployee = () => useQ<string | null>(["me"], "my_employee", {});
export const useEmployee = (id: string | null) =>
  useQ<Employee>(["employee", id], "employee_get", { p_id: id }, id !== null, false);
export const useContracts = (id: string, enabled: boolean) =>
  useQ<Contract[]>(["contracts", id], "contracts_of", { p_employee: id }, enabled, false);
export const useBalances = (id: string, year: number) =>
  useQ<Balance[]>(
    ["balances", id, year],
    "balances",
    { p_employee: id, p_year: year },
    true,
    false,
  );
export const useReviews = (id: string) =>
  useQ<Review[]>(["reviews", id], "reviews_of", { p_employee: id }, true, false);
export const useSkills = (id: string) =>
  useQ<{ name: string; level: number }[]>(
    ["skills", id],
    "skills_of",
    { p_employee: id },
    true,
    false,
  );
export const useTrainings = (id: string) =>
  useQ<Training[]>(["trainings", id], "trainings_of", { p_employee: id }, true, false);
export const useTasks = (id: string, phase: "onboarding" | "offboarding", enabled: boolean) =>
  useQ<Task[]>(
    ["tasks", id, phase],
    "tasks_of",
    { p_employee: id, p_phase: phase },
    enabled,
    false,
  );
export const useHistory = (id: string, enabled: boolean) =>
  useQ<{ at: string; action: string; by: string }[]>(
    ["history", id],
    "history",
    { p_employee: id },
    enabled,
    false,
  );
export const useLeaves = () => useQ<Leave[]>(["leaves"], "leave_list", { p_status: null });

export const useSaveEmployee = () =>
  useM<{ id: string | null; data: Record<string, unknown> }, string>("save_employee", (a, org) => ({
    p_org: org,
    p_id: a.id,
    p: a.data,
  }));
export const useSetDeparture = () =>
  useM<{ id: string; end: string; reason: string }>("set_departure", (a) => ({
    p_id: a.id,
    p_end: a.end,
    p_reason: a.reason,
  }));
export const useSaveContract = () =>
  useM<{ employee: string; data: Record<string, unknown> }>("save_contract", (a) => ({
    p_employee: a.employee,
    p_id: null,
    p: a.data,
  }));
export const useSaveBalance = () =>
  useM<{ employee: string; kind: string; year: number; days: number }>("save_balance", (a) => ({
    p_employee: a.employee,
    p_kind: a.kind,
    p_year: a.year,
    p_days: a.days,
  }));
export const useRequestLeave = () =>
  useM<Record<string, unknown>>("request_leave", (data, org) => ({
    p_org: org,
    p_employee: null,
    p: data,
  }));
export const useDecideLeave = () =>
  useM<{ id: string; approve: boolean; comment: string }>("decide_leave", (a) => ({
    p_id: a.id,
    p_approve: a.approve,
    p_comment: a.comment,
  }));
export const useCancelLeave = () => useM<string>("cancel_leave", (id) => ({ p_id: id }));
export const useSaveReview = () =>
  useM<{ employee: string; id: string | null; data: Record<string, unknown> }>(
    "save_review",
    (a) => ({ p_employee: a.employee, p_id: a.id, p: a.data }),
  );
export const useSaveSkills = () =>
  useM<{ employee: string; skills: { name: string; level: number }[] }>("save_skills", (a) => ({
    p_employee: a.employee,
    p_skills: a.skills,
  }));
export const useSaveTraining = () =>
  useM<{ employee: string; data: Record<string, unknown> }>("save_training", (a) => ({
    p_employee: a.employee,
    p_id: null,
    p: a.data,
  }));
export const useToggleTask = () =>
  useM<{ id: string; done: boolean }>("toggle_task", (a) => ({ p_id: a.id, p_done: a.done }));
export const useAddTask = () =>
  useM<{ employee: string; phase: string; title: string }>("add_task", (a) => ({
    p_employee: a.employee,
    p_phase: a.phase,
    p_title: a.title,
    p_due: null,
  }));
