import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RA_APPS } from "../../packages/shared/apps/src/index.ts";
import {
  addInstallTags,
  manifestFor,
  nestedRoutes,
  pageCopies,
  redirectsFor,
  SITE_APPS,
  topLevelRoutes,
} from "./assemble-site.mjs";

const lines = (text) => text.split("\n").filter(Boolean);

describe("redirectsFor", () => {
  it("sert la page d'accueil de l'app pour chacune de ses pages, rechargement compris", () => {
    const out = lines(
      redirectsFor([
        { path: "budget", routes: ["t", "teams"] },
        { path: "crm", routes: ["clients"] },
      ]),
    );
    // Les pages elles-mêmes sont des fichiers (copies de la page d'accueil) :
    // seules leurs sous-adresses ont besoin d'une règle.
    expect(out).not.toContain("/budget/t  /budget/  200");
    expect(out).toContain("/budget/t/*  /budget/  200");
    expect(out).toContain("/budget/teams/*  /budget/  200");
    expect(out).toContain("/crm/clients/*  /crm/  200");
  });

  it("ne capture jamais les fichiers de l'app (pas de règle /budget/*)", () => {
    const out = lines(redirectsFor([{ path: "budget", routes: ["t"] }]));
    expect(out.some((l) => l.startsWith("/budget/* "))).toBe(false);
    expect(out.some((l) => l.startsWith("/budget/_expo"))).toBe(false);
  });

  it("sans portail, envoie la racine vers la première app", () => {
    expect(lines(redirectsFor([{ path: "budget", routes: [] }]))).toContain("/  /budget/  302");
  });

  it("sans portail, garde les anciennes adresses des e-mails (/t/…, /invite/…)", () => {
    const out = lines(redirectsFor([{ path: "budget", routes: ["t", "invite"] }]));
    expect(out).toContain("/t/*  /budget/t/:splat  302");
    expect(out).toContain("/invite/*  /budget/invite/:splat  302");
    expect(out).toContain("/t  /budget/t  302");
  });

  it("avec un portail à la racine, sert ses pages sans préfixe", () => {
    const out = lines(
      redirectsFor([
        { path: "", routes: ["settings"] },
        { path: "budget", routes: [] },
      ]),
    );
    expect(out).toContain("/settings/*  /  200");
    expect(out.some((l) => l.startsWith("/  "))).toBe(false);
  });

  it("avec un portail, garde les anciens liens des e-mails vers la première app", () => {
    const out = lines(
      redirectsFor([
        { path: "", routes: ["settings", "sign-in"] },
        { path: "budget", routes: ["invite", "sign-in", "t", "teams"] },
      ]),
    );
    expect(out).toContain("/t/*  /budget/t/:splat  302");
    expect(out).toContain("/invite/*  /budget/invite/:splat  302");
    expect(out).toContain("/teams  /budget/teams  302");
    // Une page du portail l'emporte : /sign-in reste celle du portail.
    expect(out.some((l) => l.startsWith("/sign-in  /budget"))).toBe(false);
    // Les anciennes adresses passent avant les pages du portail.
    expect(out.indexOf("/t/*  /budget/t/:splat  302")).toBeLessThan(
      out.indexOf("/settings/*  /  200"),
    );
  });

  it("ne met d'étoile que sur les pages qui ont des sous-pages", () => {
    const out = lines(redirectsFor([{ path: "time", routes: ["p", "sheet"], nested: ["p"] }]));
    expect(out.some((l) => l.startsWith("/time/sheet"))).toBe(false);
    expect(out).toContain("/time/p/*  /time/  200");
  });

  it("le site réel reste sous la limite de 100 règles appliquées par Cloudflare", () => {
    const root = join(import.meta.dirname, "../..");
    const apps = SITE_APPS.map((a) => {
      const dir = join(root, a.dir, "src/app");
      return { path: a.path, routes: topLevelRoutes(dir), nested: nestedRoutes(dir) };
    });
    const out = lines(redirectsFor(apps));
    expect(out.length).toBeLessThanOrEqual(100);
  });

  it("refuse un chemin ou une route invalide", () => {
    expect(() => redirectsFor([{ path: "../x", routes: [] }])).toThrow();
    expect(() => redirectsFor([{ path: "budget", routes: ["_expo"] }])).toThrow();
  });
});

describe("pageCopies", () => {
  it("place une copie de la page d'accueil à l'adresse de chaque page", () => {
    expect(pageCopies("time", ["sheet", "team"])).toEqual([
      "time/sheet/index.html",
      "time/team/index.html",
    ]);
    expect(pageCopies("", ["settings"])).toEqual(["settings/index.html"]);
  });
});

describe("topLevelRoutes", () => {
  let dir;
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const touch = (rel) => {
    mkdirSync(join(dir, rel, ".."), { recursive: true });
    writeFileSync(join(dir, rel), "");
  };

  it("lit les premiers segments des routes Expo Router, groupes compris", () => {
    dir = mkdtempSync(join(tmpdir(), "routes-"));
    for (const f of [
      "_layout.tsx",
      "sign-in.tsx",
      "t/[token].tsx",
      "(app)/_layout.tsx",
      "(app)/index.tsx",
      "(app)/history.tsx",
      "(app)/teams/[id]/index.tsx",
      "+not-found.tsx",
      "picker.web.tsx",
    ]) {
      touch(f);
    }
    expect(topLevelRoutes(dir)).toEqual(["history", "picker", "sign-in", "t", "teams"]);
    expect(nestedRoutes(dir)).toEqual(["t", "teams"]);
  });

  it("refuse une route dynamique au premier niveau, qui capturerait les fichiers", () => {
    dir = mkdtempSync(join(tmpdir(), "routes-"));
    touch("[slug].tsx");
    expect(() => topLevelRoutes(dir)).toThrow();
  });
});

describe("pages des apps publiées", () => {
  // Le routeur retire l'adresse de base au début du chemin : sous « /sign »,
  // une page « sign-in » deviendrait « /sign/-in », introuvable.
  it("aucune page ne commence comme l'adresse de son app", () => {
    for (const app of SITE_APPS.filter((a) => a.path !== "")) {
      const routes = topLevelRoutes(join(import.meta.dirname, "../..", app.dir, "src/app"));
      expect(
        routes.filter((r) => r.startsWith(app.path)),
        app.id,
      ).toEqual([]);
    }
  });

  it("chaque action rapide du portail mène à une page qui existe dans son app", () => {
    for (const app of RA_APPS) {
      if (!app.quickAction) continue;
      const dir = join(import.meta.dirname, "../../apps", app.id, "src/app");
      const rel = app.quickAction.path === "/" ? "index" : app.quickAction.path.slice(1);
      const found = [dir, join(dir, "(app)")].some((base) => existsSync(join(base, `${rel}.tsx`)));
      expect(found, `${app.id} ${app.quickAction.path}`).toBe(true);
    }
  });
});

describe("installation sur téléphone", () => {
  const devis = SITE_APPS.find((a) => a.id === "devis");
  const pilot = SITE_APPS.find((a) => a.id === "pilot");

  it("chaque app du site a le nom et la couleur de sa fiche @ra/apps", () => {
    for (const site of SITE_APPS) {
      const app = RA_APPS.find((a) => a.id === site.id);
      expect(app, site.id).toBeDefined();
      expect(site.name).toBe(app.name);
      expect(site.face).toBe(app.accent.face);
      expect(site.ink).toBe(app.accent.ink);
      expect(site.icon).toBe(app.icon);
      expect(site.path === "" ? "/" : `/${site.path}`).toBe(app.webPath);
    }
  });

  it("le manifeste ouvre l'app en plein écran, sur son chemin, avec ses icônes", () => {
    const m = manifestFor(devis);
    expect(m.name).toBe("Ra Devis");
    expect(m.short_name).toBe("Ra Devis");
    expect(m.start_url).toBe("/devis/");
    expect(m.scope).toBe("/devis/");
    expect(m.display).toBe("standalone");
    expect(m.lang).toBe("fr");
    expect(m.icons.map((i) => `${i.src} ${i.sizes} ${i.purpose}`)).toEqual([
      "/devis/icon-192.png 192x192 any",
      "/devis/icon-512.png 512x512 any",
      "/devis/icon-512.png 512x512 maskable",
    ]);
    expect(manifestFor(pilot).start_url).toBe("/");
  });

  it("ajoute manifeste, icône iPhone et plein écran dans <head>, une seule fois", () => {
    const html = "<html><head><title>Ra Devis</title></head><body></body></html>";
    const once = addInstallTags(html, devis);
    expect(once).toContain('<link rel="manifest" href="/devis/manifest.webmanifest">');
    expect(once).toContain('<link rel="apple-touch-icon" href="/devis/apple-touch-icon.png">');
    expect(once).toContain('<meta name="apple-mobile-web-app-capable" content="yes">');
    expect(once).toContain('<meta name="apple-mobile-web-app-title" content="Ra Devis">');
    expect(once.indexOf("manifest")).toBeLessThan(once.indexOf("</head>"));
    expect(addInstallTags(once, devis)).toBe(once);
  });
});
