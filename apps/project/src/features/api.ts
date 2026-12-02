/** Appels à la base de Ra Project (espace « project »). */
import { callRpc, useKitClient, useOrgId } from "@ra/kit";
import type { Priority, ProjectStatus, TaskStatus } from "@ra/project-core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const S = "project";

export interface ProjectRow {
  id: string;
  code: string;
  name: string;
  status: ProjectStatus;
  client_name: string;
  owner_label: string;
  start_date: string | null;
  due_date: string | null;
  budget_cents: number;
  tasks: number;
  done: number;
  late: number;
  spent_cents: number;
}

export interface Task {
  id: string;
  project_id: string;
  parent_id: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  assignee: string | null;
  assignee_label: string;
  start_date: string | null;
  due_date: string | null;
  estimate_min: number | null;
  milestone: boolean;
  position: number;
  completed_at: string | null;
  logged_min: number;
  comments: number;
}

export interface Project {
  id: string;
  org_id: string;
  code: string;
  name: string;
  description: string;
  status: ProjectStatus;
  owner_user_id: string | null;
  owner_label: string;
  team_id: string | null;
  client_name: string;
  crm_deal_id: string | null;
  start_date: string | null;
  due_date: string | null;
  budget_cents: number;
  hourly_rate_cents: number;
  can_manage: boolean;
  tasks: Task[];
  dependencies: { task_id: string; depends_on: string }[];
  costs: { id: string; label: string; amount_cents: number; day: string }[];
  logged_min: number;
  docs: number;
}

export interface MyTask extends Omit<Task, "assignee_label" | "logged_min" | "comments"> {
  project_code: string;
  project_name: string;
}

export interface Stats {
  active: number;
  at_risk: number;
  open_tasks: number;
  late_tasks: number;
  done_30d: number;
  logged_30d_min: number;
  workload: { label: string; open: number }[];
}

export interface Deal {
  id: string;
  title: string;
  amount_cents: number;
  client: string;
  closed_on: string | null;
  used: boolean;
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
    queryKey: ["project", org, ...key],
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["project"] }),
  });
}

export const useProjects = () => useQ<ProjectRow[]>(["list"], "projects_list", {});
export const useProject = (id: string) =>
  useQ<Project>(["one", id], "project_get", { p_id: id }, true, false);
export const useStats = () => useQ<Stats>(["stats"], "stats", {});
export const useMyTasks = () => useQ<MyTask[]>(["mine"], "my_tasks", {});
export const useDeals = () => useQ<Deal[]>(["deals"], "my_won_deals", {});
export const useComments = (task: string) =>
  useQ<{ id: string; body: string; at: string; by: string; mine: boolean }[]>(
    ["comments", task],
    "comments_of",
    { p_task: task },
    true,
    false,
  );
export const useUtilization = (from: string, to: string, enabled: boolean) =>
  useQ<{ user_id: string; label: string; project_min: number; worked_min: number }[]>(
    ["util", from, to],
    "utilization",
    { p_from: from, p_to: to },
    enabled,
  );

export const useSaveProject = () =>
  useM<{ id: string | null; data: Record<string, unknown> }, string>("save_project", (a, org) => ({
    p_org: org,
    p_id: a.id,
    p: a.data,
  }));
export const useFromDeal = () =>
  useM<{ deal: string; code: string }, string>("from_deal", (a, org) => ({
    p_org: org,
    p_deal: a.deal,
    p_code: a.code,
  }));
export const useSaveTask = () =>
  useM<{ project: string; id: string | null; data: Record<string, unknown> }, string>(
    "save_task",
    (a) => ({
      p_project: a.project,
      p_id: a.id,
      p: a.data,
    }),
  );
export const useMoveTask = () =>
  useM<{ id: string; status: TaskStatus; position?: number | null }>("move_task", (a) => ({
    p_id: a.id,
    p_status: a.status,
    p_position: a.position ?? null,
  }));
export const useDeleteTask = () => useM<string>("delete_task", (id) => ({ p_id: id }));
export const useAddDependency = () =>
  useM<{ task: string; dependsOn: string }>("add_dependency", (a) => ({
    p_task: a.task,
    p_depends_on: a.dependsOn,
  }));
export const useRemoveDependency = () =>
  useM<{ task: string; dependsOn: string }>("remove_dependency", (a) => ({
    p_task: a.task,
    p_depends_on: a.dependsOn,
  }));
export const useAddComment = () =>
  useM<{ task: string; body: string }>("add_comment", (a) => ({ p_task: a.task, p_body: a.body }));
export const useLogTime = () =>
  useM<{ task: string; day: string; minutes: number; note: string }>("log_time", (a) => ({
    p_task: a.task,
    p_day: a.day,
    p_minutes: a.minutes,
    p_note: a.note,
  }));
export const useAddCost = () =>
  useM<{ project: string; label: string; amount: number; day: string }>("add_cost", (a) => ({
    p_project: a.project,
    p_label: a.label,
    p_amount: a.amount,
    p_day: a.day,
  }));
