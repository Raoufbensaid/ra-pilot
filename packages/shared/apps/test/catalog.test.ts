import { describe, expect, it } from "vitest";
import { findApp, RA_APPS } from "../src";

const HEX = /^#[0-9A-F]{6}$/;
const unique = (values: string[]) => new Set(values).size === values.length;

describe("RA_APPS", () => {
  it("contient le portail, ses quatre premières apps et les dix apps d'entreprise", () => {
    expect(RA_APPS.map((a) => a.id)).toEqual([
      "pilot",
      "budget",
      "devis",
      "sign",
      "crm",
      "time",
      "expense",
      "stock",
      "project",
      "support",
      "planning",
      "rh",
      "achats",
      "docs",
      "flow",
    ]);
    expect(findApp("budget")?.status).toBe("available");
    expect(findApp("devis")?.status).toBe("available");
    expect(findApp("sign")?.status).toBe("available");
    expect(findApp("crm")?.status).toBe("available");
  });

  it("donne à chaque app un identifiant, une adresse et un schéma uniques", () => {
    expect(unique(RA_APPS.map((a) => a.id))).toBe(true);
    expect(unique(RA_APPS.map((a) => a.webPath))).toBe(true);
    expect(unique(RA_APPS.map((a) => a.scheme))).toBe(true);
  });

  it("donne à chaque app face, tranche, encre et couleur de texte", () => {
    for (const app of RA_APPS) {
      for (const color of Object.values(app.accent)) expect(color).toMatch(HEX);
    }
    expect(unique(RA_APPS.map((a) => a.accent.face))).toBe(true);
  });

  it("garde l'adresse et le schéma de Ra Budget, en menthe", () => {
    const budget = findApp("budget");
    expect(budget?.webPath).toBe("/budget");
    expect(budget?.scheme).toBe("rabudget");
    expect(budget?.accent).toEqual({
      face: "#BDEBDC",
      edge: "#86D3BA",
      ink: "#0B6B52",
      text: "#0B6B52",
    });
    expect(findApp("pilot")?.webPath).toBe("/");
  });

  it("met Ra Pilot en ardoise", () => {
    expect(findApp("pilot")?.accent).toEqual({
      face: "#2A2F3D",
      edge: "#141822",
      ink: "#FFFFFF",
      text: "#2A2F3D",
    });
  });

  it("ne trouve pas une app inconnue", () => {
    expect(findApp("inconnue")).toBeUndefined();
  });
});
