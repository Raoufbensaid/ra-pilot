import { describe, expect, it } from "vitest";
import { groupApps, RA_APPS } from "../src";

const ids = (apps: { id: string }[]) => apps.map((a) => a.id);
/** Apps disponibles du catalogue (hors portail), dans l'ordre. */
const AVAILABLE = RA_APPS.filter((a) => a.id !== "pilot" && a.status === "available").map((a) => a.id);

describe("groupApps", () => {
  it("range les apps : activées, à activer, bientôt (sans le portail)", () => {
    const groups = groupApps(RA_APPS, ["budget"]);
    expect(ids(groups.active)).toEqual(["budget"]);
    expect(ids(groups.available)).toEqual(AVAILABLE.filter((id) => id !== "budget"));
    expect(ids(groups.soon)).toEqual(
      RA_APPS.filter((a) => a.status === "soon").map((a) => a.id),
    );
  });

  it("propose d'activer une app disponible pas encore ouverte", () => {
    const groups = groupApps(RA_APPS, []);
    expect(ids(groups.active)).toEqual([]);
    expect(ids(groups.available)).toEqual(AVAILABLE);
    expect(ids(groups.available).slice(0, 4)).toEqual(["budget", "devis", "sign", "crm"]);
  });

  it("ignore une app inconnue et garde l'ordre du catalogue", () => {
    const groups = groupApps(RA_APPS, ["inconnue", "budget", "pilot"]);
    expect(ids(groups.active)).toEqual(["budget"]);
    expect([...groups.active, ...groups.available, ...groups.soon]).toHaveLength(14);
  });
});
