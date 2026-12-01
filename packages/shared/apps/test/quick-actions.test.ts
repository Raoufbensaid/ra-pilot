import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findApp, quickActions, RA_APPS } from "../src";

const ROOT = join(import.meta.dirname, "../../../..");

/** Fichier de la page visée par un chemin, groupes « (app) » compris. */
function routeExists(appId: string, path: string): boolean {
  const dir = join(ROOT, "apps", appId, "src/app");
  const rel = path === "/" ? "index" : path.slice(1);
  return [dir, join(dir, "(app)")].some((base) => existsSync(join(base, `${rel}.tsx`)));
}

describe("actions rapides", () => {
  it("donne une action à chaque app, pas au portail", () => {
    expect(findApp("pilot")?.quickAction).toBeNull();
    expect(findApp("budget")?.quickAction?.label.fr).toBe("Ajouter une dépense");
    expect(findApp("devis")?.quickAction?.label.fr).toBe("Nouveau devis");
    expect(findApp("sign")?.quickAction?.label.fr).toBe("Faire signer");
    expect(findApp("crm")?.quickAction?.label.fr).toBe("Nouveau contact");
  });

  it("mène chaque action vers une page qui existe dans son app", () => {
    for (const app of RA_APPS) {
      if (!app.quickAction) continue;
      expect(app.quickAction.path.startsWith("/"), app.id).toBe(true);
      expect(routeExists(app.id, app.quickAction.path), app.id).toBe(true);
    }
  });

  it("garde l'ordre des apps ouvertes et ignore celles sans action", () => {
    const apps = ["crm", "pilot", "budget"].map((id) => findApp(id)).filter((a) => a !== undefined);
    expect(quickActions(apps).map((a) => a.id)).toEqual(["crm", "budget"]);
  });
});
