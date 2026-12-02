/** Appels à la base de Ra Flow (espace « flow »). */
import type { Action, Condition } from "@ra/flow-core";
import { callRpc, useKitClient, useOrgId } from "@ra/kit";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

const S = "flow";

export type RunStatus =
  | "running"
  | "waiting"
  | "approval"
  | "done"
  | "failed"
  | "rejected"
  | "skipped";

export interface WorkflowRow {
  id: string;
  name: string;
  description: string;
  trigger: string;
  conditions: Condition[];
  actions: Action[];
  active: boolean;
  runs_30d: number;
  failed_30d: number;
  last_run: string | null;
}

export interface RunRow {
  id: string;
  workflow_id: string;
  workflow: string;
  status: RunStatus;
  step: number;
  steps: number;
  error: string;
  resume_at: string | null;
  started_at: string;
  finished_at: string | null;
}

export interface Run extends RunRow {
  payload: Record<string, unknown>;
  logs: { step: number; message: string; at: string }[];
}

export interface Approval {
  id: string;
  title: string;
  role: string;
  status: "pending" | "approved" | "rejected";
  workflow: string;
  created_at: string;
  decided_by: string;
  decided_at: string | null;
}

export interface Stats {
  active: number;
  runs_30d: number;
  done_30d: number;
  failed_30d: number;
  waiting: number;
  pending_approvals: number;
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
    queryKey: ["flow", org, ...key],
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["flow"] }),
  });
}

/** Reprend les attentes échues et lance les flux du jour à l'ouverture de l'app. */
export function useTick() {
  const client = useKitClient();
  const org = useOrgId();
  const qc = useQueryClient();
  useEffect(() => {
    if (!org) return;
    callRpc(client, S, "tick", { p_org: org })
      .then(() => qc.invalidateQueries({ queryKey: ["flow"] }))
      .catch(() => undefined);
  }, [client, org, qc]);
}

export const useWorkflows = (enabled: boolean) =>
  useQ<WorkflowRow[]>(["workflows"], "workflows_list", {}, enabled);
export const useStats = () => useQ<Stats>(["stats"], "stats", {});
export const useRuns = (workflow: string | null, enabled: boolean) =>
  useQ<RunRow[]>(["runs", workflow], "runs_list", { p_workflow: workflow }, enabled);
export const useRun = (id: string) => useQ<Run>(["run", id], "run_get", { p_id: id }, true, false);
export const useApprovals = () => useQ<Approval[]>(["approvals"], "approvals_list", {});
export const useProjects = (enabled: boolean) => {
  const client = useKitClient();
  const org = useOrgId();
  return useQuery({
    queryKey: ["flow", org, "projects"],
    enabled: org !== null && enabled,
    queryFn: () =>
      callRpc<{ id: string; code: string; name: string }[]>(client, "project", "projects_list", {
        p_org: org,
      }),
  });
};

export const useSaveWorkflow = () =>
  useM<{ id: string | null; data: Record<string, unknown> }, string>("save_workflow", (a, org) => ({
    p_org: org,
    p_id: a.id,
    p: a.data,
  }));
export const useSetActive = () =>
  useM<{ id: string; active: boolean }>("set_active", (a) => ({ p_id: a.id, p_active: a.active }));
export const useDeleteWorkflow = () => useM<string>("delete_workflow", (id) => ({ p_id: id }));
export const useRunNow = () =>
  useM<{ id: string; payload: Record<string, unknown> | null }, string>("run_now", (a) => ({
    p_id: a.id,
    p_payload: a.payload,
  }));
export const useDecide = () =>
  useM<{ id: string; approve: boolean }>("decide", (a) => ({ p_id: a.id, p_approve: a.approve }));
