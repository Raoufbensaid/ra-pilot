/** Appels à la base de Ra Planning (espace « planning »), pour l'organisation courante. */
import { callRpc, useKitClient, useOrgId } from "@ra/kit";
import type { Warning } from "@ra/planning-core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const S = "planning";

export interface Shift {
  id: string;
  user_id: string | null;
  label_user: string;
  team_id: string | null;
  day: string;
  start_time: string;
  end_time: string;
  break_min: number;
  minutes: number;
  label: string;
  note: string;
  status: "draft" | "published";
  warnings: Warning[];
}

export interface Unavailability {
  id: string;
  user_id: string;
  label_user: string;
  day: string;
  start_time: string | null;
  end_time: string | null;
  reason: string;
}

export interface Swap {
  id: string;
  shift_id: string;
  day: string;
  start_time: string;
  end_time: string;
  requester: string;
  requester_label: string;
  target: string;
  target_label: string;
  note: string;
  status: "pending" | "accepted" | "approved" | "refused" | "rejected" | "cancelled";
  created_at: string;
}

export interface Compare {
  user_id: string;
  label_user: string;
  planned_min: number;
  worked_min: number;
  absence_min: number;
}

export interface ShiftInput {
  user_id: string | null;
  team_id: string | null;
  day: string;
  start_time: string;
  end_time: string;
  break_min: number;
  label: string;
  note: string;
}

function useQ<T>(key: unknown[], fn: string, args: Record<string, unknown>, enabled = true) {
  const client = useKitClient();
  const org = useOrgId();
  return useQuery({
    queryKey: ["planning", org, ...key],
    enabled: org !== null && enabled,
    queryFn: () => callRpc<T>(client, S, fn, { p_org: org, ...args }),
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["planning"] }),
  });
}

export const useShifts = (from: string, to: string) =>
  useQ<Shift[]>(["shifts", from, to], "shifts_between", { p_from: from, p_to: to });
export const useUnavailabilities = (from: string, to: string) =>
  useQ<Unavailability[]>(["unav", from, to], "unavailabilities_between", {
    p_from: from,
    p_to: to,
  });
export const useSwaps = () => useQ<Swap[]>(["swaps"], "swaps_list", {});
export const useCompare = (from: string, to: string, enabled: boolean) =>
  useQ<Compare[]>(["compare", from, to], "vs_actual", { p_from: from, p_to: to }, enabled);

export const useSaveShift = () =>
  useM<{ id: string | null; shift: ShiftInput }, { id: string; warnings: Warning[] }>(
    "save_shift",
    (a, org) => ({
      p_org: org,
      p_id: a.id,
      p: a.shift,
    }),
  );
export const useDeleteShift = () => useM<string>("delete_shift", (id) => ({ p_id: id }));
export const useCopyWeek = () =>
  useM<{ from: string; to: string }, number>("copy_week", (a, org) => ({
    p_org: org,
    p_from_week: a.from,
    p_to_week: a.to,
  }));
export const usePublish = () =>
  useM<{ from: string; to: string }, number>("publish", (a, org) => ({
    p_org: org,
    p_from: a.from,
    p_to: a.to,
  }));
export const useSaveUnavailability = () =>
  useM<{ day: string; start: string | null; end: string | null; reason: string }>(
    "save_unavailability",
    (a, org) => ({
      p_org: org,
      p_user: null,
      p_day: a.day,
      p_start: a.start,
      p_end: a.end,
      p_reason: a.reason,
    }),
  );
export const useDeleteUnavailability = () =>
  useM<string>("delete_unavailability", (id) => ({ p_id: id }));
export const useRequestSwap = () =>
  useM<{ shift: string; target: string; note: string }>("request_swap", (a) => ({
    p_shift: a.shift,
    p_target: a.target,
    p_note: a.note,
  }));
export const useRespondSwap = () =>
  useM<{ id: string; accept: boolean }>("respond_swap", (a) => ({
    p_id: a.id,
    p_accept: a.accept,
  }));
export const useDecideSwap = () =>
  useM<{ id: string; approve: boolean }>("decide_swap", (a) => ({
    p_id: a.id,
    p_approve: a.approve,
  }));
export const useCancelSwap = () => useM<string>("cancel_swap", (id) => ({ p_id: id }));
