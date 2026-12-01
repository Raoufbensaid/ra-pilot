/** Appels à la base de Ra Stock (espace « stock ») et aux fournisseurs (Ra Achats). */
import { callRpc, useKitClient, useOrgId } from "@ra/kit";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const S = "stock";

export interface Product {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  category: string;
  unit: string;
  cost_cents: number;
  price_cents: number;
  min_qty: number;
  reorder_qty: number;
  supplier_id: string | null;
  supplier_name: string;
  archived: boolean;
  qty: number;
  levels: Record<string, number>;
}

export interface Warehouse {
  id: string;
  name: string;
  address: string;
  archived: boolean;
}

export interface Movement {
  id: number;
  at: string;
  kind: "in" | "out" | "transfer_in" | "transfer_out" | "adjust";
  qty: number;
  unit_cost_cents: number | null;
  reason: string;
  ref: string;
  product: string;
  sku: string;
  warehouse: string;
  by: string;
}

export interface Dashboard {
  products: number;
  value_cents: number;
  sale_value_cents: number;
  low: {
    id: string;
    sku: string;
    name: string;
    unit: string;
    qty: number;
    min_qty: number;
    reorder_qty: number;
  }[];
  by_warehouse: { name: string; value_cents: number }[];
  movements_30d: number;
  out_30d_cents: number;
}

export interface InventoryRow {
  id: string;
  warehouse: string;
  status: "open" | "closed";
  started_at: string;
  closed_at: string | null;
}

export interface Inventory {
  id: string;
  warehouse_id: string;
  status: "open" | "closed";
  lines: {
    product_id: string;
    sku: string;
    name: string;
    unit: string;
    expected: number;
    counted: number | null;
  }[];
}

export interface AcceptedQuote {
  id: string;
  number: string | null;
  title: string;
  client: string;
  issued_on: string;
  consumed: boolean;
  lines: { position: number; label: string; quantity: number; unit: string }[];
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
    queryKey: ["stock", org, ...key],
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["stock"] }),
  });
}

export const useCatalog = () => useQ<Product[]>(["catalog"], "catalog", {});
export const useWarehouses = () => useQ<Warehouse[]>(["warehouses"], "warehouses_list", {});
export const useDashboard = () => useQ<Dashboard>(["dashboard"], "dashboard", {});
export const useMovements = (product: string | null) =>
  useQ<Movement[]>(["movements", product], "movements_list", {
    p_product: product,
    p_before: null,
    p_limit: 200,
  });
export const useInventories = () => useQ<InventoryRow[]>(["inventories"], "inventories_list", {});
export const useInventory = (id: string) =>
  useQ<Inventory>(["inventory", id], "inventory_get", { p_id: id }, true, false);
export const useAcceptedQuotes = (enabled: boolean) =>
  useQ<AcceptedQuote[]>(["quotes"], "my_accepted_quotes", {}, enabled);

/** Fournisseurs de l'organisation (table de Ra Achats, lecture directe protégée par la RLS). */
export function useSuppliers() {
  const org = useOrgId();
  const client = useKitClient() as unknown as {
    schema(s: string): {
      from(t: string): {
        select(c: string): {
          eq(c: string, v: unknown): PromiseLike<{ data: unknown; error: unknown }>;
        };
      };
    };
  };
  return useQuery({
    queryKey: ["stock", org, "suppliers"],
    enabled: org !== null,
    queryFn: async () => {
      const { data, error } = await client
        .schema("achats")
        .from("suppliers")
        .select("id,name,archived_at")
        .eq("org_id", org);
      if (error) throw error;
      return (data as { id: string; name: string; archived_at: string | null }[]).filter(
        (s) => !s.archived_at,
      );
    },
  });
}

export const useFindCode = () =>
  useM<string, string | null>("find_code", (code, org) => ({ p_org: org, p_code: code }));
export const useSaveProduct = () =>
  useM<{ id: string | null; data: Record<string, unknown> }, string>("save_product", (a, org) => ({
    p_org: org,
    p_id: a.id,
    p: a.data,
  }));
export const useArchiveProduct = () =>
  useM<{ id: string; archived: boolean }>("archive_product", (a) => ({
    p_id: a.id,
    p_archived: a.archived,
  }));
export const useSaveWarehouse = () =>
  useM<{ name: string }, string>("save_warehouse", (a, org) => ({
    p_org: org,
    p_id: null,
    p_name: a.name,
    p_address: "",
  }));
export const useMove = () => useM<Record<string, unknown>>("move", (p, org) => ({ p_org: org, p }));
export const useStartInventory = () =>
  useM<string, string>("start_inventory", (wh, org) => ({ p_org: org, p_warehouse: wh }));
export const useCountLine = () =>
  useM<{ inventory: string; product: string; counted: number | null }>("count_line", (a) => ({
    p_inventory: a.inventory,
    p_product: a.product,
    p_counted: a.counted,
  }));
export const useCloseInventory = () =>
  useM<string, number>("close_inventory", (id) => ({ p_id: id }));
export const useConsumeQuote = () =>
  useM<{ quote: string; warehouse: string; lines: { product_id: string; qty: number }[] }, number>(
    "consume_quote",
    (a, org) => ({
      p_org: org,
      p_quote: a.quote,
      p_warehouse: a.warehouse,
      p_lines: a.lines,
    }),
  );
