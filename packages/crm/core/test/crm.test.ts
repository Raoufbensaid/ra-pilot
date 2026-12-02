import { describe, expect, it } from "vitest";
import {
  ACTIVITY_KINDS,
  CONTACT_STATUSES,
  type Deal,
  isOpen,
  OPEN_STAGES,
  pipeline,
  STAGES,
  taskBucket,
  validateContact,
  validateDeal,
  validateTask,
  wonThisMonth,
} from "../src";

function deal(stage: Deal["stage"], amountCents: number, closedOn: string | null = null): Deal {
  return { stage, amountCents, closedOn };
}

describe("étapes et statuts", () => {
  it("les affaires avancent de nouveau à négociation, puis gagné ou perdu", () => {
    expect(STAGES).toEqual(["new", "proposal", "negotiation", "won", "lost"]);
    expect(OPEN_STAGES).toEqual(["new", "proposal", "negotiation"]);
    expect(isOpen("proposal")).toBe(true);
    expect(isOpen("won")).toBe(false);
  });
  it("contacts : prospect, client ou inactif ; journal : appel, e-mail, rendez-vous, note", () => {
    expect(CONTACT_STATUSES).toEqual(["prospect", "client", "inactive"]);
    expect(ACTIVITY_KINDS).toEqual(["call", "email", "meeting", "note"]);
  });
});

describe("pipeline", () => {
  it("compte et additionne les affaires par étape, et le total des affaires ouvertes", () => {
    const p = pipeline([
      deal("new", 1000),
      deal("new", 2500),
      deal("negotiation", 10000),
      deal("won", 50000, "2026-12-01"),
      deal("lost", 700, "2026-11-02"),
    ]);
    expect(p.byStage.new).toEqual({ count: 2, cents: 3500 });
    expect(p.byStage.proposal).toEqual({ count: 0, cents: 0 });
    expect(p.byStage.negotiation).toEqual({ count: 1, cents: 10000 });
    expect(p.byStage.won).toEqual({ count: 1, cents: 50000 });
    expect(p.openCount).toBe(3);
    expect(p.openCents).toBe(13500);
  });
  it("gagné ce mois : seulement les affaires gagnées clôturées depuis le 1er du mois", () => {
    const deals = [
      deal("won", 50000, "2026-12-01"),
      deal("won", 9000, "2026-11-30"),
      deal("lost", 700, "2026-12-02"),
    ];
    expect(wonThisMonth(deals, "2026-12-15")).toEqual({ count: 1, cents: 50000 });
  });
});

describe("taskBucket", () => {
  it("classe une tâche : en retard, aujourd'hui, à venir ou faite", () => {
    expect(taskBucket({ dueOn: "2026-11-30", done: false }, "2026-12-01")).toBe("overdue");
    expect(taskBucket({ dueOn: "2026-12-01", done: false }, "2026-12-01")).toBe("today");
    expect(taskBucket({ dueOn: "2026-12-02", done: false }, "2026-12-01")).toBe("upcoming");
    expect(taskBucket({ dueOn: "2026-11-30", done: true }, "2026-12-01")).toBe("done");
  });
});

describe("validation", () => {
  it("un contact a besoin d'un nom et d'un statut connu", () => {
    expect(validateContact({ name: " ", status: "prospect" })).toEqual(["name_missing"]);
    expect(validateContact({ name: "Paul", status: "ami" })).toEqual(["status_invalid"]);
    expect(validateContact({ name: "Paul", status: "client" })).toEqual([]);
  });
  it("une affaire a besoin d'un titre, d'un montant positif et d'une étape connue", () => {
    expect(validateDeal({ title: "", amountCents: 100, stage: "new" })).toEqual(["title_missing"]);
    expect(validateDeal({ title: "Site", amountCents: -1, stage: "new" })).toEqual([
      "amount_invalid",
    ]);
    expect(validateDeal({ title: "Site", amountCents: 1.5, stage: "new" })).toEqual([
      "amount_invalid",
    ]);
    expect(validateDeal({ title: "Site", amountCents: 0, stage: "rêve" })).toEqual([
      "stage_invalid",
    ]);
    expect(validateDeal({ title: "Site", amountCents: 0, stage: "won" })).toEqual([]);
  });
  it("une tâche a besoin d'un titre et d'une vraie date", () => {
    expect(validateTask({ title: "", dueOn: "2026-12-01" })).toEqual(["title_missing"]);
    expect(validateTask({ title: "Rappeler", dueOn: "2026-02-31" })).toEqual(["date_invalid"]);
    expect(validateTask({ title: "Rappeler", dueOn: "2026-12-01" })).toEqual([]);
  });
});
