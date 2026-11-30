import type { CategoryKey, InsightPurchase } from "./allocate";
import { type BudgetStatus, budgetStatus } from "./budget";
import { type MonthKey, monthOf, shiftMonth } from "./months";
import {
  type Comparison,
  categoryTotals,
  compareToPrevious,
  type MonthTotal,
  monthlyTotals,
  summarizeMonth,
} from "./summary";

/** Seuils de la remarque « À retenir » : les deux doivent être dépassés. */
export const INSIGHT_MIN_RATIO = 0.25;
export const INSIGHT_MIN_CENTS = 2000;

export interface CategoryAmount {
  category: CategoryKey;
  cents: number;
}

export interface DashboardInsight {
  category: CategoryKey;
  /** Dépensé ce mois dans la catégorie. */
  cents: number;
  /** Moyenne des 3 mois précédents (mois vides compris). */
  averageCents: number;
  /** Écart relatif avec la moyenne (0.5 = +50 %). */
  ratio: number;
}

export interface DashboardDigest {
  month: MonthKey;
  monthCents: number;
  comparison: Comparison;
  /** Estimation de fin de mois au rythme actuel. */
  projectionCents: number;
  budget: BudgetStatus | null;
  trend: { months: MonthTotal[]; averageCents: number };
  topCategories: CategoryAmount[];
  insight: DashboardInsight | null;
}

function inMonth(purchases: InsightPurchase[], month: MonthKey): InsightPurchase[] {
  return purchases.filter((p) => monthOf(p.purchasedOn) === month);
}

/** La catégorie qui s'écarte le plus de sa moyenne des 3 mois précédents. */
function findInsight(purchases: InsightPurchase[], month: MonthKey): DashboardInsight | null {
  const past = new Map<CategoryKey, number>();
  for (let i = 1; i <= 3; i++) {
    for (const c of categoryTotals(inMonth(purchases, shiftMonth(month, -i)))) {
      past.set(c.category, (past.get(c.category) ?? 0) + c.cents);
    }
  }
  let best: DashboardInsight | null = null;
  for (const c of categoryTotals(inMonth(purchases, month))) {
    const averageCents = Math.round((past.get(c.category) ?? 0) / 3);
    if (averageCents <= 0) continue;
    const ratio = (c.cents - averageCents) / averageCents;
    if (ratio <= INSIGHT_MIN_RATIO || c.cents - averageCents < INSIGHT_MIN_CENTS) continue;
    if (!best || ratio > best.ratio)
      best = { category: c.category, cents: c.cents, averageCents, ratio };
  }
  return best;
}

/**
 * Chiffres du tableau de bord Ra Pilot pour le mois de `today`, calculés avec
 * les mêmes fonctions que le Bilan de Ra Budget : ils ne peuvent pas diverger.
 */
export function dashboardDigest(
  purchases: InsightPurchase[],
  today: string,
  monthlyBudgetCents: number | null,
): DashboardDigest {
  const month = monthOf(today);
  const summary = summarizeMonth(purchases, month, today);
  const months = monthlyTotals(purchases, month, 6);
  return {
    month,
    monthCents: summary.totalCents,
    comparison: compareToPrevious(purchases, month, today),
    projectionCents: summary.projectionCents ?? summary.totalCents,
    budget:
      monthlyBudgetCents !== null && monthlyBudgetCents > 0
        ? budgetStatus(monthlyBudgetCents, summary.totalCents, month, today)
        : null,
    trend: {
      months,
      averageCents: Math.round(months.reduce((s, m) => s + m.cents, 0) / months.length),
    },
    topCategories: summary.byCategory
      .slice(0, 4)
      .map((c) => ({ category: c.category, cents: c.cents })),
    insight: findInsight(purchases, month),
  };
}
