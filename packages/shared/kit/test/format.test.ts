import { describe, expect, it } from "vitest";
import {
  addDays,
  formatCents,
  formatMinutes,
  isoWeekStart,
  monthBounds,
  parseEuros,
  parseHours,
  parseQuantity,
  roleAtLeast,
  toCsv,
} from "../src/format";

describe("montants", () => {
  it("formate les centimes en français et en anglais", () => {
    expect(formatCents(123456, "fr")).toBe("1 234,56 €");
    expect(formatCents(-5, "fr")).toBe("-0,05 €");
    expect(formatCents(123456, "en")).toBe("€1,234.56");
  });

  it("lit un montant saisi, sinon null", () => {
    expect(parseEuros("12,5")).toBe(1250);
    expect(parseEuros(" 1 200.99 ")).toBe(120099);
    expect(parseEuros("12,345")).toBeNull();
    expect(parseEuros("-3")).toBeNull();
    expect(parseEuros("")).toBeNull();
  });

  it("lit une quantité positive à trois décimales", () => {
    expect(parseQuantity("1,5")).toBe(1.5);
    expect(parseQuantity("0")).toBeNull();
    expect(parseQuantity("2.0001")).toBeNull();
  });
});

describe("durées", () => {
  it("affiche des minutes en heures", () => {
    expect(formatMinutes(450, "fr")).toBe("7 h 30");
    expect(formatMinutes(60, "fr")).toBe("1 h");
    expect(formatMinutes(-15, "fr")).toBe("-0 h 15");
    expect(formatMinutes(95, "en")).toBe("1h35");
  });

  it("lit « 7:30 », « 7h30 » ou « 7,5 » en minutes", () => {
    expect(parseHours("7:30")).toBe(450);
    expect(parseHours("7h30")).toBe(450);
    expect(parseHours("7,5")).toBe(450);
    expect(parseHours("25:00")).toBeNull();
    expect(parseHours("abc")).toBeNull();
  });
});

describe("dates", () => {
  it("avance d'un nombre de jours, mois et années compris", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("donne le lundi de la semaine", () => {
    expect(isoWeekStart("2026-12-03")).toBe("2026-11-30");
    expect(isoWeekStart("2026-12-06")).toBe("2026-11-30");
    expect(isoWeekStart("2026-11-30")).toBe("2026-11-30");
  });

  it("donne le premier et le dernier jour du mois", () => {
    expect(monthBounds("2026-02-14")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthBounds("2028-02-14")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });
});

describe("rôles", () => {
  it("compare les rôles de l'organisation", () => {
    expect(roleAtLeast("admin", "manager")).toBe(true);
    expect(roleAtLeast("member", "manager")).toBe(false);
    expect(roleAtLeast(null, "member")).toBe(false);
  });
});

describe("export CSV", () => {
  it("sépare par des points-virgules et protège les guillemets et les formules", () => {
    const csv = toCsv(
      ["Nom", "Note"],
      [
        ["Dupont; Jean", 'Il a dit "oui"'],
        ["=SOMME(A1)", 12.5],
      ],
    );
    expect(csv).toBe('﻿Nom;Note\r\n"Dupont; Jean";"Il a dit ""oui"""\r\n"\'=SOMME(A1)";12.5\r\n');
  });

  it("neutralise aussi les formules cachées derrière une tabulation, un retour ou un signe pleine largeur", () => {
    for (const v of ["\t=1+1", "\r=1+1", " =1+1", "＝1+1", "＋1", "－1", "＠SUM(A1)"]) {
      const line = toCsv(["x"], [[v]]).split("\r\n")[1] ?? "";
      expect(line.startsWith(`"'`), JSON.stringify(v)).toBe(true);
    }
  });
});
