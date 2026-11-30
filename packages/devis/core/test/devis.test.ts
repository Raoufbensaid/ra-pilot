import { describe, expect, it } from "vitest";
import {
  formatLineDate,
  formatQuoteNumber,
  lineTotal,
  needsFollowUp,
  parseLineDate,
  type QuoteLine,
  quoteState,
  quoteTotals,
  UNITS,
  unitLabel,
  validateDraft,
} from "../src";

function line(quantity: number, unitPriceCents: number, vatRate = 2000): QuoteLine {
  return { label: "Prestation", quantity, unit: "u", unitPriceCents, vatRate };
}

describe("lineTotal", () => {
  it("multiplie quantité et prix HT", () => {
    expect(lineTotal(line(3, 1250))).toBe(3750);
  });
  it("arrondit au centime le plus proche, la moitié vers le haut", () => {
    expect(lineTotal(line(0.333, 1000))).toBe(333);
    expect(lineTotal(line(1.5, 15))).toBe(23); // 22,5 → 23
    expect(lineTotal(line(2.125, 100))).toBe(213); // 212,5 → 213
  });
  it("évite les erreurs de virgule flottante", () => {
    expect(lineTotal(line(1.005, 1000))).toBe(1005);
    expect(lineTotal(line(0.1, 3))).toBe(0); // 0,3 → 0
  });
});

describe("quoteTotals", () => {
  it("calcule la TVA par taux, sur la somme des lignes du taux", () => {
    const t = quoteTotals([line(1, 1001, 2000), line(1, 1001, 2000), line(2, 500, 550)], true);
    expect(t.htCents).toBe(3002);
    expect(t.vatByRate).toEqual([
      { rate: 550, baseCents: 1000, vatCents: 55 },
      { rate: 2000, baseCents: 2002, vatCents: 400 },
    ]);
    expect(t.vatCents).toBe(455);
    expect(t.ttcCents).toBe(3457);
  });
  it("arrondit la TVA d'un taux une seule fois", () => {
    // 3 × 0,10 € à 20 % : 0,06 € de TVA (et non 3 × 0,02 €).
    const t = quoteTotals([line(1, 10), line(1, 10), line(1, 10)], true);
    expect(t.vatCents).toBe(6);
  });
  it("ignore les taux à 0 % dans le détail de la TVA", () => {
    const t = quoteTotals([line(1, 5000, 0), line(1, 1000, 2000)], true);
    expect(t.vatByRate).toEqual([{ rate: 2000, baseCents: 1000, vatCents: 200 }]);
    expect(t.ttcCents).toBe(6200);
  });
  it("ne calcule aucune TVA en franchise (art. 293 B)", () => {
    const t = quoteTotals([line(2, 4000, 2000)], false);
    expect(t).toEqual({ htCents: 8000, vatByRate: [], vatCents: 0, ttcCents: 8000 });
  });
  it("donne des zéros pour un devis vide", () => {
    expect(quoteTotals([], true)).toEqual({ htCents: 0, vatByRate: [], vatCents: 0, ttcCents: 0 });
  });
});

describe("formatQuoteNumber", () => {
  it("écrit D-année-numéro sur 4 chiffres", () => {
    expect(formatQuoteNumber(2026, 1)).toBe("D-2026-0001");
    expect(formatQuoteNumber(2027, 12345)).toBe("D-2027-12345");
  });
});

describe("quoteState", () => {
  it("garde brouillon, accepté et refusé", () => {
    expect(quoteState("draft", "2026-01-01", "2026-12-01")).toBe("draft");
    expect(quoteState("accepted", "2026-01-01", "2026-12-01")).toBe("accepted");
    expect(quoteState("refused", "2026-01-01", "2026-12-01")).toBe("refused");
  });
  it("passe un devis envoyé en expiré après sa date de validité", () => {
    expect(quoteState("sent", "2026-12-01", "2026-12-01")).toBe("sent");
    expect(quoteState("sent", "2026-12-01", "2026-12-02")).toBe("expired");
  });
});

describe("needsFollowUp", () => {
  const today = "2026-12-20";
  it("relance un devis envoyé depuis plus de 7 jours", () => {
    expect(
      needsFollowUp({ status: "sent", sentOn: "2026-12-12", validUntil: "2027-01-30" }, today),
    ).toBe(true);
    expect(
      needsFollowUp({ status: "sent", sentOn: "2026-12-13", validUntil: "2027-01-30" }, today),
    ).toBe(false);
  });
  it("relance un devis qui expire dans 7 jours ou moins", () => {
    expect(
      needsFollowUp({ status: "sent", sentOn: "2026-12-19", validUntil: "2026-12-27" }, today),
    ).toBe(true);
    expect(
      needsFollowUp({ status: "sent", sentOn: "2026-12-19", validUntil: "2026-12-28" }, today),
    ).toBe(false);
  });
  it("ne relance ni un devis expiré, ni un devis répondu, ni un brouillon", () => {
    expect(
      needsFollowUp({ status: "sent", sentOn: "2026-11-01", validUntil: "2026-12-19" }, today),
    ).toBe(false);
    expect(
      needsFollowUp({ status: "accepted", sentOn: "2026-11-01", validUntil: "2027-01-01" }, today),
    ).toBe(false);
    expect(needsFollowUp({ status: "draft", sentOn: null, validUntil: "2027-01-01" }, today)).toBe(
      false,
    );
  });
});

describe("validateDraft", () => {
  const ok = { clientId: "c1", lines: [line(1, 100)] };
  it("accepte un devis complet", () => {
    expect(validateDraft(ok)).toEqual([]);
  });
  it("signale le client, les lignes et les valeurs impossibles", () => {
    expect(validateDraft({ clientId: null, lines: [] })).toEqual([
      "client_missing",
      "lines_missing",
    ]);
    expect(validateDraft({ ...ok, lines: [{ ...line(0, 100) }] })).toEqual(["quantity_invalid"]);
    expect(validateDraft({ ...ok, lines: [{ ...line(1, -1) }] })).toEqual(["price_invalid"]);
    expect(validateDraft({ ...ok, lines: [{ ...line(1, 100), label: "  " }] })).toEqual([
      "label_missing",
    ]);
    expect(validateDraft({ ...ok, lines: [{ ...line(1, 100), vatRate: 1900 }] })).toEqual([
      "vat_invalid",
    ]);
  });
});

describe("UNITS", () => {
  it("propose les unités courantes, chacune une seule fois", () => {
    const codes = UNITS.map((u) => u.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of ["u", "pce", "forfait", "h", "jour", "m²", "kg", "lot"]) {
      expect(codes).toContain(code);
    }
  });
  it("donne un libellé en français et en anglais à chaque unité", () => {
    for (const u of UNITS) {
      expect(u.fr.length).toBeGreaterThan(0);
      expect(u.en.length).toBeGreaterThan(0);
    }
  });
  it("unitLabel : libellé connu, ou le texte tel quel pour une ancienne unité libre", () => {
    expect(unitLabel("h", "fr")).toBe("Heure (h)");
    expect(unitLabel("jour", "en")).toBe("Day (jour)");
    expect(unitLabel("caisse", "fr")).toBe("caisse");
  });
});

describe("parseLineDate", () => {
  it("lit une date tapée en jour/mois/année", () => {
    expect(parseLineDate("30/11/2026")).toEqual({ ok: true, iso: "2026-11-30" });
    expect(parseLineDate(" 3/1/2026 ")).toEqual({ ok: true, iso: "2026-01-03" });
    expect(parseLineDate("30-11-2026")).toEqual({ ok: true, iso: "2026-11-30" });
    expect(parseLineDate("30.11.26")).toEqual({ ok: true, iso: "2026-11-30" });
  });
  it("accepte aussi le format du calendrier (AAAA-MM-JJ)", () => {
    expect(parseLineDate("2026-11-30")).toEqual({ ok: true, iso: "2026-11-30" });
  });
  it("une saisie vide veut dire : pas de date", () => {
    expect(parseLineDate("")).toEqual({ ok: true, iso: null });
    expect(parseLineDate("   ")).toEqual({ ok: true, iso: null });
  });
  it("refuse une date qui n'existe pas ou illisible", () => {
    expect(parseLineDate("31/02/2026")).toEqual({ ok: false });
    expect(parseLineDate("13/13/2026")).toEqual({ ok: false });
    expect(parseLineDate("demain")).toEqual({ ok: false });
    expect(parseLineDate("1/1/1999")).toEqual({ ok: false });
  });
});

describe("formatLineDate", () => {
  it("affiche la date en jour/mois/année", () => {
    expect(formatLineDate("2026-01-03")).toBe("03/01/2026");
  });
});

describe("validateDraft et dates de ligne", () => {
  it("refuse une date de ligne invalide", () => {
    const bad = { ...line(1, 100), date: "2026-02-31" };
    expect(validateDraft({ clientId: "c", lines: [bad] })).toEqual(["date_invalid"]);
    const ok = { ...line(1, 100), date: "2026-02-28" };
    expect(validateDraft({ clientId: "c", lines: [ok] })).toEqual([]);
  });
});
