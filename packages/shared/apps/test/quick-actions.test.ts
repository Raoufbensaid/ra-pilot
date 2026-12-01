import { describe, expect, it } from "vitest";
import { findApp, quickActions, RA_APPS } from "../src";

// Que chaque action mène à une page existante : vérifié dans
// tooling/scripts/assemble-site.test.mjs, qui lit les fichiers des apps.
describe("actions rapides", () => {
  it("donne une action à chaque app, pas au portail", () => {
    expect(findApp("pilot")?.quickAction).toBeNull();
    expect(findApp("budget")?.quickAction?.label.fr).toBe("Ajouter une dépense");
    expect(findApp("devis")?.quickAction?.label.fr).toBe("Nouveau devis");
    expect(findApp("sign")?.quickAction?.label.fr).toBe("Faire signer");
    expect(findApp("crm")?.quickAction?.label.fr).toBe("Nouveau contact");
  });

  it("donne un chemin absolu et un libellé dans les deux langues", () => {
    for (const app of RA_APPS) {
      if (!app.quickAction) continue;
      expect(app.quickAction.path.startsWith("/"), app.id).toBe(true);
      expect(app.quickAction.label.en.length, app.id).toBeGreaterThan(0);
    }
  });

  it("garde l'ordre des apps ouvertes et ignore celles sans action", () => {
    const apps = ["crm", "pilot", "budget"].map((id) => findApp(id)).filter((a) => a !== undefined);
    expect(quickActions(apps).map((a) => a.id)).toEqual(["crm", "budget"]);
  });
});
