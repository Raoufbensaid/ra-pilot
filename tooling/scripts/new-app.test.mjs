import { describe, expect, it } from "vitest";
import { appFiles } from "./new-app.mjs";

const crm = {
  id: "crm",
  name: "Ra CRM",
  tagline: { fr: "Tes clients et tes suivis, au même endroit.", en: "Your clients." },
  icon: "users",
  webPath: "/crm",
  scheme: "racrm",
  status: "soon",
};

describe("appFiles", () => {
  it("configure l'app Expo depuis le catalogue (nom, slug, schéma, adresse)", () => {
    const files = appFiles(crm);
    const app = JSON.parse(files["app.json"]).expo;
    expect(app.name).toBe("Ra CRM");
    expect(app.slug).toBe("ra-crm");
    expect(app.scheme).toBe("racrm");
    expect(app.experiments.baseUrl).toBe("/crm");
    expect(app.userInterfaceStyle).toBe("light");
    expect(JSON.parse(files["package.json"]).name).toBe("@ra/crm-app");
  });

  it("active l'app à l'ouverture et affiche la page « Bientôt disponible »", () => {
    const files = appFiles(crm);
    expect(files["src/app/_layout.tsx"]).toContain('useActivateApp("crm")');
    expect(files["src/app/index.tsx"]).toContain('findApp("crm")');
    expect(files["src/app/sign-in.tsx"]).toContain("SignInScreen");
  });

  it("ne met jamais de clé dans les fichiers générés", () => {
    const all = Object.values(appFiles(crm)).join("\n");
    expect(all).not.toMatch(/sb_publishable_[A-Za-z0-9]{10,}|service_role/);
    expect(appFiles(crm)[".env"]).toBeUndefined();
  });

  it("refuse un identifiant d'app invalide", () => {
    expect(() => appFiles({ ...crm, id: "../x" })).toThrow();
  });
});
