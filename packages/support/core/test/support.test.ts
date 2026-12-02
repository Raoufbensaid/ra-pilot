import { describe, expect, it } from "vitest";
import { classify, slaDue, slaState, suggestArticles, suggestMacros, tokens } from "../src";

describe("classement automatique (règles, sans IA payante)", () => {
  it("reconnaît la facturation et l'urgence", () => {
    expect(classify("Facture en double", "On m'a prélevé deux fois, remboursement svp")).toEqual({
      category: "billing",
      priority: "high",
    });
    expect(classify("Site en panne !", "Plus rien ne marche, c'est urgent, bloqué")).toEqual({
      category: "bug",
      priority: "urgent",
    });
  });

  it("reste neutre faute d'indice", () => {
    expect(classify("Bonjour", "Une petite question")).toEqual({
      category: "question",
      priority: "normal",
    });
  });

  it("comprend l'anglais", () => {
    expect(classify("Invoice issue", "I was charged twice, refund please").category).toBe(
      "billing",
    );
    expect(classify("Cannot login", "password reset does not work").category).toBe("account");
  });
});

describe("suggestions", () => {
  const articles = [
    { id: "a", title: "Changer son mot de passe", body: "Clique sur mot de passe oublié…" },
    { id: "b", title: "Télécharger une facture", body: "Les factures sont dans Mon compte." },
    { id: "c", title: "Horaires du support", body: "Du lundi au vendredi." },
  ];

  it("ignore accents, casse et petits mots", () => {
    expect(tokens("Où est ma FACTURE ?")).toEqual(["facture"]);
  });

  it("classe les articles par mots communs", () => {
    const s = suggestArticles("Je n'arrive pas à retrouver ma facture", articles);
    expect(s.map((a) => a.id)).toEqual(["b"]);
    expect(suggestArticles("mot de passe perdu", articles)[0]?.id).toBe("a");
    expect(suggestArticles("rien à voir", articles)).toEqual([]);
  });

  it("propose les réponses types proches", () => {
    const macros = [
      { id: "m1", title: "Remboursement", body: "Ton remboursement est en cours." },
      { id: "m2", title: "Bienvenue", body: "Merci de nous avoir écrit." },
    ];
    expect(suggestMacros("Quand aurai-je mon remboursement ?", macros)[0]?.id).toBe("m1");
  });
});

describe("délais de réponse (SLA)", () => {
  const sla = { low: 2880, normal: 1440, high: 240, urgent: 60 };

  it("calcule l'échéance selon la priorité", () => {
    expect(slaDue("2026-12-01T10:00:00.000Z", "urgent", sla)).toBe("2026-12-01T11:00:00.000Z");
    expect(slaDue("2026-12-01T10:00:00.000Z", "normal", sla)).toBe("2026-12-02T10:00:00.000Z");
  });

  it("indique dépassé, bientôt, ou dans les temps", () => {
    const due = "2026-12-01T11:00:00.000Z";
    expect(slaState(due, null, "2026-12-01T11:30:00.000Z")).toBe("breached");
    expect(slaState(due, null, "2026-12-01T10:45:00.000Z")).toBe("soon");
    expect(slaState(due, null, "2026-12-01T10:00:00.000Z")).toBe("ok");
    expect(slaState(due, "2026-12-01T10:50:00.000Z", "2026-12-02T00:00:00.000Z")).toBe("met");
    expect(slaState(due, "2026-12-01T11:10:00.000Z", "2026-12-02T00:00:00.000Z")).toBe("breached");
  });
});
