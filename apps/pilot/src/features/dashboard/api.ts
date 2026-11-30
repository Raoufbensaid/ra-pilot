/**
 * Tableau de bord : une seule source, la passerelle budget.pilot_dashboard.
 * Le portail ne lit jamais les tables de Ra Budget. Les chiffres sont calculés
 * avec les mêmes fonctions que le Bilan (@ra/insights) : ils ne peuvent pas
 * différer de ce que montre Ra Budget.
 */
import { useSession } from "@ra/auth";
import type { CategoryId } from "@ra/core";
import { type DashboardDigest, dashboardDigest, type InsightPurchase } from "@ra/insights";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export type ActionKind =
  | "expense_to_approve"
  | "settlement_to_approve"
  | "repayment_to_confirm"
  | "repayment_to_send"
  | "team_invitation";

export interface DashboardAction {
  kind: ActionKind;
  teamId: string;
  teamName: string;
  expenseId: string | null;
  title: string | null;
  amountCents: number | null;
  person: string | null;
}

export interface Dashboard {
  digest: DashboardDigest;
  actions: DashboardAction[];
  actionCount: number;
  owedCents: number;
  oweCents: number;
}

interface Raw {
  today: string;
  monthly_budget_cents: number | null;
  action_count: number;
  owed_cents: number;
  owe_cents: number;
  actions: {
    kind: ActionKind;
    team_id: string;
    team_name: string;
    expense_id: string | null;
    title: string | null;
    amount_cents: number | null;
    person: string | null;
  }[];
  purchases: {
    id: string;
    on: string;
    total_paid_cents: number | null;
    items: { cents: number | null; category: CategoryId | null }[];
  }[];
  team_shares: { id: string; on: string; cents: number; category: CategoryId | null }[];
}

/**
 * Réponse de la passerelle → dépenses au format du Bilan. Une part de Team
 * compte comme une dépense d'un seul article, exactement comme dans Ra Budget.
 */
export function toPurchases(raw: Pick<Raw, "purchases" | "team_shares">): InsightPurchase[] {
  const item = (cents: number | null, categoryId: CategoryId | null) => ({
    rawLabel: "",
    name: null,
    quantity: 1,
    unit: "piece" as const,
    totalPriceCents: cents,
    categoryId,
  });
  return [
    ...raw.purchases.map((p) => ({
      id: p.id,
      merchant: null,
      purchasedOn: p.on,
      totalPaidCents: p.total_paid_cents,
      items: p.items.map((i) => item(i.cents, i.category)),
    })),
    ...raw.team_shares.map((s) => ({
      id: `team-${s.id}`,
      merchant: null,
      purchasedOn: s.on,
      totalPaidCents: s.cents,
      items: [item(s.cents, s.category)],
    })),
  ];
}

/** Données du tableau de bord, seulement si Ra Budget est activée. */
export function useDashboard(enabled: boolean) {
  const userId = useSession().session?.user.id ?? null;
  return useQuery({
    queryKey: ["dashboard", userId],
    enabled: enabled && userId !== null,
    queryFn: async (): Promise<Dashboard> => {
      const { data, error } = await supabase.schema("budget").rpc("pilot_dashboard");
      if (error) throw error;
      const raw = data as Raw;
      return {
        digest: dashboardDigest(toPurchases(raw), raw.today, raw.monthly_budget_cents),
        actions: raw.actions.map((a) => ({
          kind: a.kind,
          teamId: a.team_id,
          teamName: a.team_name,
          expenseId: a.expense_id,
          title: a.title,
          amountCents: a.amount_cents,
          person: a.person,
        })),
        actionCount: raw.action_count,
        owedCents: raw.owed_cents,
        oweCents: raw.owe_cents,
      };
    },
  });
}
