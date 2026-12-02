/** Appels à la base de Ra Expense (espace « expense ») et au stockage des justificatifs. */

import { useSession } from "@ra/auth";
import type { Category } from "@ra/expense-core";
import { callRpc, useKitClient, useOrgId } from "@ra/kit";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { PickedFile } from "./receipt-picker";

const S = "expense";
export const BUCKET = "expense-receipts";

export type ReportStatus = "draft" | "submitted" | "approved" | "rejected" | "paid";

export interface ReportRow {
  id: string;
  user_id: string;
  user_label: string;
  title: string;
  status: ReportStatus;
  total_cents: number;
  submitted_at: string | null;
  paid_at: string | null;
  comment: string;
  created_at: string;
  items: number;
  over_cap: boolean;
}

export interface Item {
  id: string;
  report_id: string;
  day: string;
  category: Category;
  merchant: string;
  amount_cents: number;
  vat_cents: number;
  km: number | null;
  cv: number | null;
  receipt_path: string | null;
  note: string;
  over_cap: boolean;
}

export interface Report extends Omit<ReportRow, "items" | "over_cap" | "created_at"> {
  org_id: string;
  mine: boolean;
  items: Item[];
}

export interface Settings {
  mileage_rates: Record<string, number>;
  caps: Partial<Record<Category, number>>;
  receipt_above_cents: number;
}

export interface Stats {
  total_cents: number;
  to_approve_cents: number;
  to_approve_count: number;
  to_pay_cents: number;
  over_cap_count: number;
  by_category: { category: Category; cents: number }[];
  by_month: { month: string; cents: number }[];
  by_user: { label: string; cents: number }[];
}

export interface AccountingLine {
  day: string;
  user_label: string;
  report_title: string;
  category: Category;
  merchant: string;
  amount_cents: number;
  vat_cents: number;
  status: string;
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
    queryKey: ["expense", org, ...key],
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["expense"] }),
  });
}

export const useReports = (scope: "mine" | "team", enabled = true) =>
  useQ<ReportRow[]>(["reports", scope], "reports_list", { p_scope: scope }, enabled);
export const useReport = (id: string) =>
  useQ<Report>(["report", id], "report_get", { p_id: id }, true, false);
export const useSettings = () => useQ<Settings>(["settings"], "get_settings", {});
export const useStats = (from: string, to: string, enabled: boolean) =>
  useQ<Stats>(["stats", from, to], "stats", { p_from: from, p_to: to }, enabled);
export const useAccounting = (from: string, to: string, enabled: boolean) =>
  useQ<AccountingLine[]>(
    ["accounting", from, to],
    "accounting",
    { p_from: from, p_to: to },
    enabled,
  );

export const useSaveReport = () =>
  useM<{ id: string | null; title: string }, string>("save_report", (a, org) => ({
    p_org: org,
    p_id: a.id,
    p_title: a.title,
  }));
export const useDeleteReport = () => useM<string>("delete_report", (id) => ({ p_id: id }));
export const useSaveItem = () =>
  useM<
    { report: string; id: string | null; data: Record<string, unknown> },
    { id: string; amount_cents: number; over_cap: boolean }
  >("save_item", (a) => ({ p_report: a.report, p_id: a.id, p: a.data }));
export const useDeleteItem = () => useM<string>("delete_item", (id) => ({ p_id: id }));
export const useSubmit = () => useM<string>("submit_report", (id) => ({ p_id: id }));
export const useDecide = () =>
  useM<{ id: string; approve: boolean; comment: string }>("decide_report", (a) => ({
    p_id: a.id,
    p_approve: a.approve,
    p_comment: a.comment,
  }));
export const useMarkPaid = () => useM<string>("mark_paid", (id) => ({ p_id: id }));
export const useSaveSettings = () =>
  useM<Settings>("save_settings", (p, org) => ({ p_org: org, p }));

/** Envoie un justificatif dans « <org>/<compte>/<fichier> » et renvoie son chemin. */
export function useUploadReceipt() {
  const org = useOrgId();
  const userId = useSession().session?.user.id ?? null;
  return useMutation({
    mutationFn: async (file: PickedFile) => {
      if (!org || !userId) throw new Error("forbidden");
      const name = `${crypto.randomUUID().replace(/-/g, "")}.${file.ext}`;
      const path = `${org}/${userId}/${name}`;
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, file.blob, { contentType: file.type });
      if (error) throw error;
      return path;
    },
  });
}

/** Lien de lecture temporaire (5 min) d'un justificatif. */
export async function receiptUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}
