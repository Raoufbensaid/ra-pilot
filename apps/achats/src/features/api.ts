/** Appels à la base de Ra Achats (espace « achats ») et à Ra Stock (entrepôts, produits). */
import { callRpc, useKitClient, useOrgId } from "@ra/kit";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const S = "achats";

export type ReqStatus = "draft" | "submitted" | "approved" | "rejected" | "ordered" | "cancelled";
export type OrderStatus = "draft" | "sent" | "partial" | "received" | "cancelled";
export type InvStatus = "to_check" | "mismatch" | "approved" | "paid" | "disputed";

export interface Supplier {
  id: string;
  name: string;
  contact_name: string;
  email: string;
  phone: string;
  address: string;
  siret: string;
  payment_days: number;
  notes: string;
  rating: number | null;
  archived_at: string | null;
  spend_year_cents: number;
  open_orders: number;
  late_orders: number;
}

export interface RequestRow {
  id: string;
  title: string;
  category: string;
  status: ReqStatus;
  estimated_cents: number;
  needed_by: string | null;
  requester_label: string;
  created_at: string;
  comment: string;
  source: string;
  mine: boolean;
  offers: number;
}

export interface Request extends RequestRow {
  org_id: string;
  justification: string;
  threshold_cents: number;
  lines: {
    position: number;
    product_id: string | null;
    label: string;
    qty: number;
    unit_cents: number;
  }[];
  offers: never;
}

export interface RequestDetail extends Omit<Request, "offers"> {
  offers: {
    id: string;
    supplier_id: string;
    supplier_name: string;
    total_cents: number;
    delay_days: number;
    note: string;
    chosen: boolean;
  }[];
}

export interface OrderRow {
  id: string;
  number: string;
  supplier_name: string;
  status: OrderStatus;
  total_cents: number;
  ordered_on: string | null;
  expected_on: string | null;
  category: string;
  late: boolean;
}

export interface Order extends Omit<OrderRow, "supplier_name" | "late"> {
  supplier_id: string;
  supplier: Supplier;
  note: string;
  received_cents: number;
  lines: {
    position: number;
    product_id: string | null;
    label: string;
    qty: number;
    unit_cents: number;
    received_qty: number;
  }[];
  invoices: Invoice[];
}

export interface Invoice {
  id: string;
  supplier_id: string;
  order_id: string | null;
  number: string;
  invoice_date: string;
  due_date: string | null;
  amount_ht_cents: number;
  vat_cents: number;
  status: InvStatus;
  supplier_name?: string;
  order_number?: string | null;
  overdue?: boolean;
}

export interface Stats {
  threshold_cents: number;
  spend_cents: number;
  open_orders: number;
  late_orders: number;
  requests_pending: number;
  invoices_to_pay_cents: number;
  invoices_mismatch: number;
  by_supplier: { name: string; cents: number }[];
  budgets: { category: string; budget_cents: number; spent_cents: number }[];
}

export interface Suggestion {
  product_id: string;
  sku: string;
  name: string;
  unit: string;
  qty: number;
  min_qty: number;
  reorder_qty: number;
  cost_cents: number;
  supplier_id: string | null;
  supplier_name: string;
}

function useQ<T>(
  key: unknown[],
  fn: string,
  args: Record<string, unknown>,
  enabled = true,
  withOrg = true,
  schema = S,
) {
  const client = useKitClient();
  const org = useOrgId();
  return useQuery({
    queryKey: ["achats", org, ...key],
    enabled: org !== null && enabled,
    queryFn: () => callRpc<T>(client, schema, fn, withOrg ? { p_org: org, ...args } : args),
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["achats"] }),
  });
}

export const useStats = (year: number, enabled: boolean) =>
  useQ<Stats>(["stats", year], "stats", { p_year: year }, enabled);
export const useSuppliers = () => useQ<Supplier[]>(["suppliers"], "suppliers_list", {});
export const useRequests = (scope: "mine" | "all", enabled = true) =>
  useQ<RequestRow[]>(["requests", scope], "requests_list", { p_scope: scope }, enabled);
export const useRequest = (id: string) =>
  useQ<RequestDetail>(["request", id], "request_get", { p_id: id }, true, false);
export const useOrders = (enabled: boolean) =>
  useQ<OrderRow[]>(["orders"], "orders_list", {}, enabled);
export const useOrder = (id: string) =>
  useQ<Order>(["order", id], "order_get", { p_id: id }, true, false);
export const useInvoices = (enabled: boolean) =>
  useQ<Invoice[]>(["invoices"], "invoices_list", {}, enabled);
export const useSuggestions = (enabled: boolean) =>
  useQ<Suggestion[]>(["reorder"], "reorder_suggestions", {}, enabled);
export const useQuotes = () =>
  useQ<{ id: string; number: string | null; title: string; client: string }[]>(
    ["quotes"],
    "my_accepted_quotes",
    {},
  );
export const useWarehouses = () =>
  useQ<{ id: string; name: string; archived: boolean }[]>(
    ["warehouses"],
    "warehouses_list",
    {},
    true,
    true,
    "stock",
  );
export const useProducts = () =>
  useQ<{ id: string; sku: string; name: string; cost_cents: number; archived: boolean }[]>(
    ["products"],
    "catalog",
    {},
    true,
    true,
    "stock",
  );

export const useSaveSupplier = () =>
  useM<{ id: string | null; data: Record<string, unknown> }, string>("save_supplier", (a, org) => ({
    p_org: org,
    p_id: a.id,
    p: a.data,
  }));
export const useArchiveSupplier = () =>
  useM<{ id: string; archived: boolean }>("archive_supplier", (a) => ({
    p_id: a.id,
    p_archived: a.archived,
  }));
export const useSaveRequest = () =>
  useM<{ id: string | null; data: Record<string, unknown> }, string>("save_request", (a, org) => ({
    p_org: org,
    p_id: a.id,
    p: a.data,
  }));
export const useSubmitRequest = () => useM<string>("submit_request", (id) => ({ p_id: id }));
export const useDecideRequest = () =>
  useM<{ id: string; approve: boolean; comment: string }>("decide_request", (a) => ({
    p_id: a.id,
    p_approve: a.approve,
    p_comment: a.comment,
  }));
export const useCancelRequest = () => useM<string>("cancel_request", (id) => ({ p_id: id }));
export const useSaveOffer = () =>
  useM<{ request: string; supplier: string; total: number; delay: number; note: string }>(
    "save_offer",
    (a) => ({
      p_request: a.request,
      p_supplier: a.supplier,
      p_total: a.total,
      p_delay: a.delay,
      p_note: a.note,
    }),
  );
export const useChooseOffer = () => useM<string>("choose_offer", (id) => ({ p_offer: id }));
export const useCreateOrder = () =>
  useM<Record<string, unknown>, string>("create_order", (p, org) => ({ p_org: org, p }));
export const useOrderStatus = () =>
  useM<{ id: string; status: string }>("set_order_status", (a) => ({
    p_id: a.id,
    p_status: a.status,
  }));
export const useReceive = () =>
  useM<{ order: string; warehouse: string; lines: { position: number; qty: number }[] }>(
    "receive",
    (a) => ({
      p_order: a.order,
      p_warehouse: a.warehouse,
      p_lines: a.lines,
    }),
  );
export const useSaveInvoice = () =>
  useM<Record<string, unknown>, string>("save_invoice", (p, org) => ({ p_org: org, p }));
export const useInvoiceStatus = () =>
  useM<{ id: string; status: string }>("set_invoice_status", (a) => ({
    p_id: a.id,
    p_status: a.status,
  }));
export const useSaveBudget = () =>
  useM<{ year: number; category: string; amount: number }>("save_budget", (a, org) => ({
    p_org: org,
    p_year: a.year,
    p_category: a.category,
    p_amount: a.amount,
  }));
export const useSaveSettings = () =>
  useM<number>("save_settings", (v, org) => ({ p_org: org, p_threshold: v }));
export const useFromQuote = () =>
  useM<string, string>("request_from_quote", (q, org) => ({ p_org: org, p_quote: q }));
