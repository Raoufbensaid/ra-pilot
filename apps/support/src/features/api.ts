/** Appels à la base de Ra Support (espace « support »). */
import { callRpc, useKitClient, useOrgId } from "@ra/kit";
import type { Category, Priority, TicketStatus } from "@ra/support-core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

const S = "support";

export interface TicketRow {
  id: string;
  number: number;
  subject: string;
  status: TicketStatus;
  priority: Priority;
  category: Category;
  channel: string;
  requester_name: string;
  requester_email: string;
  assignee: string | null;
  assignee_label: string;
  sla_due_at: string | null;
  first_response_at: string | null;
  csat: number | null;
  created_at: string;
  updated_at: string;
  last_kind: "agent" | "customer" | "system" | null;
}

export interface Message {
  id: string;
  kind: "agent" | "customer" | "system";
  body: string;
  internal: boolean;
  at: string;
  by: string;
}

export interface Ticket extends Omit<TicketRow, "last_kind"> {
  org_id: string;
  solved_at: string | null;
  csat_comment: string;
  has_link: boolean;
  messages: Message[];
  history: {
    id: string;
    number: number;
    subject: string;
    status: TicketStatus;
    created_at: string;
  }[];
  docs: number;
}

export interface Article {
  id: string;
  title: string;
  body: string;
  category: string;
  published: boolean;
  views: number;
}

export interface Macro {
  id: string;
  title: string;
  body: string;
}

export interface Rule {
  id: string;
  name: string;
  keyword: string;
  set_category: Category | null;
  set_priority: Priority | null;
  set_assignee: string | null;
  assignee_label: string;
  active: boolean;
}

export interface Settings {
  form_enabled: boolean;
  sla: Record<Priority, number>;
  public_key: string | null;
}

export interface Stats {
  open: number;
  unassigned: number;
  breached: number;
  created_30d: number;
  solved_30d: number;
  first_response_min: number | null;
  resolution_min: number | null;
  sla_met_pct: number | null;
  csat: number | null;
  csat_count: number;
  by_category: { category: Category; count: number }[];
  by_day: { day: string; count: number }[];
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
    queryKey: ["support", org, ...key],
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["support"] }),
  });
}

export const useTickets = (scope: string) =>
  useQ<TicketRow[]>(["tickets", scope], "tickets_list", { p_scope: scope });
export const useTicket = (id: string) => {
  const client = useKitClient();
  const org = useOrgId();
  return useQuery({
    queryKey: ["support", org, "ticket", id],
    enabled: org !== null,
    // Les réponses du client arrivent sans recharger la page.
    refetchInterval: 15_000,
    queryFn: () => callRpc<Ticket>(client, S, "ticket_get", { p_id: id }),
  });
};
export const useStats = () => useQ<Stats>(["stats"], "stats", {});
export const useArticles = () => useQ<Article[]>(["articles"], "articles_list", {});
export const useMacros = () => useQ<Macro[]>(["macros"], "macros_list", {});
export const useRules = (enabled: boolean) => useQ<Rule[]>(["rules"], "rules_list", {}, enabled);
export const useSettings = () => useQ<Settings>(["settings"], "get_settings", {});
export const useCrmMatch = (id: string) =>
  useQ<{ id: string; name: string; company: string; open_deals: number; won_cents: number } | null>(
    ["crm", id],
    "crm_match",
    { p_id: id },
    true,
    false,
  );

export const useCreateTicket = () =>
  useM<Record<string, unknown>, string>("create_ticket", (p, org) => ({ p_org: org, p }));
export const useReply = () =>
  useM<{ id: string; body: string; internal: boolean; status?: string | null }>("reply", (a) => ({
    p_id: a.id,
    p_body: a.body,
    p_internal: a.internal,
    p_status: a.status ?? null,
  }));
export const useUpdateTicket = () =>
  useM<{ id: string; patch: Record<string, unknown> }>("update_ticket", (a) => ({
    p_id: a.id,
    p: a.patch,
  }));
export const useNewLink = () => useM<string, string>("new_link", (id) => ({ p_id: id }));
export const useToCrm = () => useM<string, string>("to_crm", (id) => ({ p_id: id }));
export const useSaveArticle = () =>
  useM<{ id: string | null; data: Record<string, unknown> }, string>("save_article", (a, org) => ({
    p_org: org,
    p_id: a.id,
    p: a.data,
  }));
export const useDeleteArticle = () => useM<string>("delete_article", (id) => ({ p_id: id }));
export const useSaveMacro = () =>
  useM<{ id: string | null; title: string; body: string }, string>("save_macro", (a, org) => ({
    p_org: org,
    p_id: a.id,
    p_title: a.title,
    p_body: a.body,
  }));
export const useDeleteMacro = () => useM<string>("delete_macro", (id) => ({ p_id: id }));
export const useSaveRule = () =>
  useM<Record<string, unknown>, string>("save_rule", (p, org) => ({ p_org: org, p_id: null, p }));
export const useDeleteRule = () => useM<string>("delete_rule", (id) => ({ p_id: id }));
export const useSaveSettings = () =>
  useM<{ form: boolean; sla: Record<Priority, number> }>("save_settings", (a, org) => ({
    p_org: org,
    p_form_enabled: a.form,
    p_sla: a.sla,
  }));
export const useRotateKey = () => useM<void, string>("rotate_key", (_, org) => ({ p_org: org }));

// ── Pages publiques (sans compte) ──
async function pub<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export interface PublicForm {
  org_name: string;
  articles: { id: string; title: string; body: string; category: string }[];
}
export interface PublicTicket {
  number: number;
  subject: string;
  status: TicketStatus;
  created_at: string;
  csat: number | null;
  org_name: string;
  messages: { kind: "agent" | "customer" | "system"; body: string; at: string; by: string }[];
}

export const publicForm = (key: string) => pub<PublicForm>("public_form", { p_key: key });
export const submitPublic = (a: {
  key: string;
  name: string;
  email: string;
  subject: string;
  body: string;
  channel: "form" | "chat";
}) =>
  pub<string>("submit_public", {
    p_key: a.key,
    p_name: a.name,
    p_email: a.email,
    p_subject: a.subject,
    p_body: a.body,
    p_channel: a.channel,
  });
export const publicTicket = (token: string) =>
  pub<PublicTicket>("public_ticket", { p_token: token });
export const publicReply = (token: string, body: string) =>
  pub<null>("public_reply", { p_token: token, p_body: body });
export const publicRate = (token: string, score: number, comment: string) =>
  pub<null>("public_rate", { p_token: token, p_score: score, p_comment: comment });

/** Adresse publique d'une page de l'app (site web). */
export function publicUrl(path: string): string {
  const origin =
    typeof window !== "undefined" && window.location
      ? window.location.origin
      : (process.env.EXPO_PUBLIC_SITE_URL ?? "https://ra-pilot.pages.dev");
  return `${origin}/support${path}`;
}
