import { describe, expect, it } from "vitest";
import {
  accountFor,
  extractReceipt,
  guessCategory,
  MILEAGE_RATES,
  mileageCents,
  overCap,
} from "../src";

describe("lecture d'un ticket (texte de l'OCR)", () => {
  it("trouve le total TTC, la date et le commerçant", () => {
    const text = `RESTAURANT LE MARAIS
12 rue des Rosiers
Le 14/11/2026 12:41
2 Plat du jour 28,00
1 Café 2,50
TOTAL TTC 30,50 EUR
dont TVA 10% 2,77`;
    expect(extractReceipt(text)).toEqual({
      amountCents: 3050,
      vatCents: 277,
      date: "2026-11-14",
      merchant: "Restaurant Le Marais",
      category: "meal",
    });
  });

  it("prend le plus grand montant s'il n'y a pas de ligne « total »", () => {
    const r = extractReceipt("STATION TOTALENERGIES\n2026-10-03\nGAZOLE 45,12 L\nMONTANT 82.30\n");
    expect(r.amountCents).toBe(8230);
    expect(r.date).toBe("2026-10-03");
    expect(r.category).toBe("fuel");
  });

  it("renvoie des valeurs vides pour un texte illisible", () => {
    expect(extractReceipt("@@@ ### ")).toEqual({
      amountCents: null,
      vatCents: null,
      date: null,
      merchant: "",
      category: "other",
    });
  });

  it("ignore le numéro de TVA intracommunautaire de l'entreprise", () => {
    const r = extractReceipt(
      "TOTAL TTC 82,50\nNo TVA INTRACOM: FR 73 542 034 921\nN° TVA FR 12,34 56\nSIRET 542 034,92",
    );
    expect(r.amountCents).toBe(8250);
    expect(r.vatCents).toBeNull();
  });

  it("lit la TVA dans un tableau HT / TVA / TTC sur la même ligne", () => {
    const r = extractReceipt("TOTAL TTC 82,50\nTVA 20,00% 68,75 13,75 82,50");
    expect(r.vatCents).toBe(1375);
  });

  it("lit la TVA dans un tableau dont l'en-tête est sur la ligne du dessus", () => {
    const r = extractReceipt("Taux HT TVA TTC\n20,00% 68,75 13,75 82,50\nTOTAL TTC 82,50");
    expect(r.vatCents).toBe(1375);
  });

  it("ne prend pas le taux (20,00 %) pour le montant de TVA", () => {
    expect(extractReceipt("TOTAL 82,50\nTVA 13,75 (20,00%)").vatCents).toBe(1375);
  });

  it("additionne les TVA de plusieurs taux", () => {
    const r = extractReceipt("TOTAL TTC 13,20\nTVA 20% 1,00\nTVA 5,5% 0,20");
    expect(r.vatCents).toBe(120);
  });

  it("préfère la ligne « total TVA » au détail par taux", () => {
    const r = extractReceipt("TVA 20% 1,00\nTVA 5,5% 0,20\nTOTAL TVA 1,20\nTOTAL TTC 13,20");
    expect(r.vatCents).toBe(120);
  });

  it("ne prend pas le total HT pour le total à payer", () => {
    const r = extractReceipt("TOTAL TTC 82,50\nTOTAL HT 68,75\nTVA 20% 13,75");
    expect(r.amountCents).toBe(8250);
    expect(r.vatCents).toBe(1375);
  });

  it("écarte une TVA supérieure ou égale au total", () => {
    expect(extractReceipt("TOTAL TTC 10,00\nTVA 25,00").vatCents).toBeNull();
  });

  it("devine la catégorie à partir des mots du ticket", () => {
    expect(guessCategory("HOTEL IBIS nuitée")).toBe("hotel");
    expect(guessCategory("SNCF billet TGV")).toBe("transport");
    expect(guessCategory("Autoroutes APRR péage")).toBe("toll");
    expect(guessCategory("Indigo parking")).toBe("parking");
  });
});

describe("indemnités kilométriques", () => {
  it("applique le barème selon la puissance fiscale", () => {
    expect(mileageCents(100, 5, MILEAGE_RATES)).toBe(6360);
    expect(mileageCents(100, 3, MILEAGE_RATES)).toBe(5290);
    expect(mileageCents(10, 9, MILEAGE_RATES)).toBe(697);
    expect(mileageCents(0, 5, MILEAGE_RATES)).toBe(0);
  });
});

describe("politique de dépenses", () => {
  it("signale un dépassement de plafond", () => {
    expect(overCap("meal", 2500, { meal: 2000 })).toBe(true);
    expect(overCap("meal", 1800, { meal: 2000 })).toBe(false);
    expect(overCap("hotel", 20000, {})).toBe(false);
  });

  it("donne le compte comptable de chaque catégorie", () => {
    expect(accountFor("meal")).toBe("625600");
    expect(accountFor("mileage")).toBe("625100");
    expect(accountFor("other")).toBe("628800");
  });
});
