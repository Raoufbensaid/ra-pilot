import { describe, expect, it } from "vitest";
import { type AnalyticsData, answer, change, insights, metrics, periodOf } from "../src";

const data: AnalyticsData = {
  from: "2026-11-03",
  to: "2026-12-02",
  prev_from: "2026-10-04",
  prev_to: "2026-11-02",
  events: {
    "support.ticket_created": { cur: 40, prev: 20 },
    "support.ticket_solved": { cur: 30, prev: 28 },
    "project.task_done": { cur: 6, prev: 12 },
    "achats.order_sent": { cur: 2, prev: 0 },
  },
  sums: {
    expense_approved_cents: { cur: 120000, prev: 100000 },
    orders_cents: { cur: 50000, prev: 0 },
    invoices_paid_cents: { cur: 0, prev: 0 },
  },
  worked_min: { cur: 9600, prev: 9000 },
  weekly: [],
  snapshots: {
    support: { breached: 3, open: 12 },
    project: { late_tasks: 0 },
    stock: null,
  },
};

describe("périodes", () => {
  it("compare à la période précédente de même durée", () => {
    expect(periodOf("30d", "2026-12-02")).toEqual({
      from: "2026-11-03",
      to: "2026-12-02",
      prevFrom: "2026-10-04",
      prevTo: "2026-11-02",
    });
    expect(periodOf("month", "2026-12-02")).toEqual({
      from: "2026-12-01",
      to: "2026-12-02",
      prevFrom: "2026-11-01",
      prevTo: "2026-11-02",
    });
  });

  it("calcule une évolution, sans inventer quand la base est nulle", () => {
    expect(change(40, 20)).toBe(100);
    expect(change(6, 12)).toBe(-50);
    expect(change(2, 0)).toBeNull();
  });
});

describe("indicateurs", () => {
  it("ne garde que les chiffres réellement présents", () => {
    const m = metrics(data);
    expect(m.find((x) => x.key === "tickets_created")).toMatchObject({
      cur: 40,
      prev: 20,
      change: 100,
    });
    expect(m.find((x) => x.key === "worked")).toMatchObject({ unit: "minutes", cur: 9600 });
    expect(m.find((x) => x.key === "leaves_approved")).toBeUndefined();
  });
});

describe("points à retenir (règles, sans IA)", () => {
  it("signale les fortes variations avec assez de volume et les alertes en cours", () => {
    const keys = insights(data).map((i) => `${i.key}:${i.params.metric ?? ""}`);
    expect(keys).toContain("rise:tickets_created");
    expect(keys).toContain("fall:tasks_done");
    expect(keys).toContain("alert_breached:");
    // 2 commandes contre 0 : pas de pourcentage inventé.
    expect(keys.some((k) => k.endsWith("orders_sent"))).toBe(false);
    expect(keys).not.toContain("alert_late_tasks:");
  });
});

describe("questions sur les données", () => {
  it("répond avec le chiffre réel", () => {
    expect(answer("Combien de demandes clients ce mois ?", data)).toMatchObject({
      metric: "tickets_created",
      cur: 40,
    });
    expect(answer("how many hours worked?", data)).toMatchObject({ metric: "worked", cur: 9600 });
    expect(answer("Montant des notes de frais", data)).toMatchObject({ metric: "expenses_cents" });
  });

  it("avoue ne pas savoir plutôt que d'inventer", () => {
    expect(answer("Quel temps fera-t-il demain ?", data)).toBeNull();
    expect(answer("Combien de congés ?", data)).toBeNull();
  });
});
