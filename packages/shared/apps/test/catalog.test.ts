import { describe, expect, it } from "vitest";
import { findApp, RA_APPS } from "../src";

const HEX = /^#[0-9A-F]{6}$/;
const unique = (values: string[]) => new Set(values).size === values.length;

describe("RA_APPS", () => {
  it("contient le portail, Ra Budget et les apps à venir", () => {
    expect(RA_APPS.map((a) => a.id)).toEqual(["pilot", "budget", "devis", "sign", "crm"]);
    expect(findApp("budget")?.status).toBe("available");
    expect(findApp("crm")?.status).toBe("soon");
  });

  it("donne à chaque app un identifiant, une adresse et un schéma uniques", () => {
    expect(unique(RA_APPS.map((a) => a.id))).toBe(true);
    expect(unique(RA_APPS.map((a) => a.webPath))).toBe(true);
    expect(unique(RA_APPS.map((a) => a.scheme))).toBe(true);
  });

  it("donne à chaque app ses couleurs d'accent en clair et en sombre", () => {
    for (const app of RA_APPS) {
      for (const mode of [app.accent.light, app.accent.dark]) {
        for (const color of Object.values(mode)) expect(color).toMatch(HEX);
      }
    }
    expect(unique(RA_APPS.map((a) => a.accent.light.accent))).toBe(true);
  });

  it("garde l'adresse, le schéma et le vert de Ra Budget", () => {
    const budget = findApp("budget");
    expect(budget?.webPath).toBe("/budget");
    expect(budget?.scheme).toBe("rabudget");
    expect(budget?.accent.light.accent).toBe("#0E7C66");
    expect(budget?.accent.dark.accent).toBe("#3CC9A4");
    expect(findApp("pilot")?.webPath).toBe("/");
  });

  it("ne trouve pas une app inconnue", () => {
    expect(findApp("inconnue")).toBeUndefined();
  });
});
