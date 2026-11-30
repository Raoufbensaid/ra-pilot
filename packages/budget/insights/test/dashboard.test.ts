import { describe, expect, it } from "vitest";
import {
  categoryTotals,
  compareToPrevious,
  dashboardDigest,
  type InsightItem,
  type InsightPurchase,
  summarizeMonth,
} from "../src";

function item(cents: number | null, categoryId: InsightItem["categoryId"]): InsightItem {
  return {
    rawLabel: "x",
    name: null,
    quantity: 1,
    unit: "piece",
    totalPriceCents: cents,
    categoryId,
  };
}

let seq = 0;
function purchase(
  purchasedOn: string,
  items: InsightItem[],
  totalPaidCents: number | null = null,
): InsightPurchase {
  seq++;
  return { id: `p${seq}`, merchant: null, purchasedOn, totalPaidCents, items };
}

const TODAY = "2026-11-15";

describe("dashboardDigest", () => {
  it("donne les mêmes chiffres que le Bilan pour le mois en cours", () => {
    const purchases = [
      purchase("2026-11-02", [item(1000, "alimentation"), item(500, "restauration")], 1400),
      purchase("2026-11-10", [item(2333, "transport"), item(null, "loisirs")], 3000),
      purchase("2026-10-05", [item(4200, "alimentation")]),
      purchase("2026-10-20", [item(900, "alimentation")]),
    ];
    const d = dashboardDigest(purchases, TODAY, null);
    const month = summarizeMonth(purchases, "2026-11", TODAY);
    expect(d.monthCents).toBe(month.totalCents);
    expect(d.projectionCents).toBe(month.projectionCents);
    expect(d.comparison).toEqual(compareToPrevious(purchases, "2026-11", TODAY));
    expect(d.topCategories).toEqual(
      categoryTotals(purchases.filter((p) => p.purchasedOn.startsWith("2026-11")))
        .slice(0, 4)
        .map((c) => ({ category: c.category, cents: c.cents })),
    );
  });

  it("garde 4 catégories au plus, de la plus grosse à la plus petite", () => {
    const purchases = [
      purchase("2026-11-01", [
        item(100, "alimentation"),
        item(500, "restauration"),
        item(300, "transport"),
        item(200, "loisirs"),
        item(400, "abonnements"),
      ]),
    ];
    const d = dashboardDigest(purchases, TODAY, null);
    expect(d.topCategories.map((c) => c.category)).toEqual([
      "restauration",
      "abonnements",
      "transport",
      "loisirs",
    ]);
  });

  it("trace 6 mois, mois vides à zéro, et leur moyenne", () => {
    const purchases = [
      purchase("2026-06-03", [item(600, "alimentation")]),
      purchase("2026-11-03", [item(1200, "alimentation")]),
      purchase("2026-05-03", [item(99999, "alimentation")]),
    ];
    const d = dashboardDigest(purchases, TODAY, null);
    expect(d.trend.months).toEqual([
      { month: "2026-06", cents: 600 },
      { month: "2026-07", cents: 0 },
      { month: "2026-08", cents: 0 },
      { month: "2026-09", cents: 0 },
      { month: "2026-10", cents: 0 },
      { month: "2026-11", cents: 1200 },
    ]);
    expect(d.trend.averageCents).toBe(300);
  });

  it("calcule le budget restant, ou null sans budget", () => {
    const purchases = [purchase("2026-11-03", [item(15000, "alimentation")])];
    const d = dashboardDigest(purchases, TODAY, 60000);
    expect(d.budget).toMatchObject({
      budgetCents: 60000,
      spentCents: 15000,
      remainingCents: 45000,
    });
    expect(d.budget?.used).toBeCloseTo(0.25);
    expect(dashboardDigest(purchases, TODAY, null).budget).toBeNull();
  });

  it("signale une catégorie au-delà de 25 % et de 20 € de sa moyenne sur 3 mois", () => {
    const purchases = [
      purchase("2026-08-04", [item(6000, "restauration")]),
      purchase("2026-09-04", [item(6000, "restauration")]),
      purchase("2026-10-04", [item(6000, "restauration")]),
      purchase("2026-11-04", [item(9000, "restauration")]),
    ];
    const d = dashboardDigest(purchases, TODAY, null);
    expect(d.insight).toEqual({
      category: "restauration",
      cents: 9000,
      averageCents: 6000,
      ratio: 0.5,
    });
  });

  it("ne signale rien sous 20 € d'écart, même au-delà de 25 %", () => {
    const purchases = [
      purchase("2026-08-04", [item(1000, "restauration")]),
      purchase("2026-09-04", [item(1000, "restauration")]),
      purchase("2026-10-04", [item(1000, "restauration")]),
      purchase("2026-11-04", [item(2500, "restauration")]),
    ];
    expect(dashboardDigest(purchases, TODAY, null).insight).toBeNull();
  });

  it("choisit l'écart relatif le plus fort quand plusieurs catégories dépassent", () => {
    const purchases = [
      purchase("2026-10-04", [item(9000, "restauration"), item(3000, "transport")]),
      purchase("2026-11-04", [item(12000, "restauration"), item(9000, "transport")]),
    ];
    const d = dashboardDigest(purchases, TODAY, null);
    expect(d.insight?.category).toBe("transport");
    expect(d.insight?.averageCents).toBe(1000);
  });

  it("reste lisible pour un compte neuf", () => {
    const d = dashboardDigest([], TODAY, null);
    expect(d.monthCents).toBe(0);
    expect(d.comparison.ratio).toBeNull();
    expect(d.topCategories).toEqual([]);
    expect(d.insight).toBeNull();
    expect(d.trend.averageCents).toBe(0);
    expect(d.projectionCents).toBe(0);
  });
});
