import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { redirectsFor, topLevelRoutes } from "./assemble-site.mjs";

const lines = (text) => text.split("\n").filter(Boolean);

describe("redirectsFor", () => {
  it("sert la page d'accueil de l'app pour chacune de ses pages, rechargement compris", () => {
    const out = lines(
      redirectsFor([
        { path: "budget", routes: ["t", "teams"] },
        { path: "crm", routes: ["clients"] },
      ]),
    );
    expect(out).toContain("/budget/t  /budget/  200");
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
      out.indexOf("/settings  /  200"),
    );
  });

  it("refuse un chemin ou une route invalide", () => {
    expect(() => redirectsFor([{ path: "../x", routes: [] }])).toThrow();
    expect(() => redirectsFor([{ path: "budget", routes: ["_expo"] }])).toThrow();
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
  });

  it("refuse une route dynamique au premier niveau, qui capturerait les fichiers", () => {
    dir = mkdtempSync(join(tmpdir(), "routes-"));
    touch("[slug].tsx");
    expect(() => topLevelRoutes(dir)).toThrow();
  });
});
