// Assemble le site Ra Pilot : construit la version web de chaque app et
// regroupe le tout dans dist-site/ (portail à la racine, chaque app sous son
// chemin : /budget, /crm…), avec le fichier _redirects de Cloudflare Pages.
//
// Lancer : pnpm build:site            (construit puis assemble)
//          pnpm build:site --no-build (assemble les dist/ déjà construits)
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Les apps publiées : dossier source et chemin sur le site ("" = racine). */
export const SITE_APPS = [
  { dir: "apps/pilot", path: "" },
  { dir: "apps/budget", path: "budget" },
  { dir: "apps/devis", path: "devis" },
  { dir: "apps/sign", path: "sign" },
  { dir: "apps/crm", path: "crm" },
];

const VALID_PATH = /^[a-z0-9-]*$/;
const VALID_ROUTE = /^[a-z0-9][a-z0-9-]*$/;
// Dossiers de fichiers produits par Expo : une page ne doit jamais les masquer.
const RESERVED = new Set(["assets"]);

/**
 * Premiers segments des pages d'une app Expo Router (dossier src/app).
 * Les groupes « (app) » sont traversés ; les fichiers spéciaux (_layout,
 * +not-found…) et la page d'accueil (index) sont ignorés.
 */
export function topLevelRoutes(appRoutesDir) {
  const found = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const name = entry.name;
      if (name.startsWith("_") || name.startsWith("+") || name.startsWith(".")) continue;
      if (entry.isDirectory() && /^\(.+\)$/.test(name)) {
        walk(join(dir, name));
        continue;
      }
      const segment = entry.isDirectory()
        ? name
        : name.replace(/(\.(web|native|ios|android))?\.[jt]sx?$/, "");
      if (segment === "index") continue;
      if (segment.startsWith("[")) {
        throw new Error(`Route dynamique au premier niveau interdite : ${join(dir, name)}`);
      }
      found.add(segment);
    }
  };
  walk(appRoutesDir);
  return [...found].sort();
}

/**
 * Règles _redirects. Chez Cloudflare, ces règles passent avant les fichiers :
 * on ne réécrit donc que les adresses des pages (jamais « /budget/* », qui
 * capturerait aussi les fichiers JavaScript). Chaque page sert la page
 * d'accueil de son app, qui affiche ensuite la bonne page dans le navigateur.
 * La cible est le dossier (« /budget/ ») et non « index.html » : Cloudflare
 * retire « .html » des adresses, ce qui ferait boucler la règle.
 */
export function redirectsFor(apps) {
  const lines = [];
  for (const { path, routes } of apps) {
    if (!VALID_PATH.test(path)) throw new Error(`Chemin d'app invalide : ${path}`);
    const prefix = path === "" ? "" : `/${path}`;
    for (const route of routes) {
      if (!VALID_ROUTE.test(route) || RESERVED.has(route)) {
        throw new Error(`Route invalide pour ${prefix || "/"} : ${route}`);
      }
      lines.push(`${prefix}/${route}  ${prefix}/  200`);
      lines.push(`${prefix}/${route}/*  ${prefix}/  200`);
    }
  }
  const portal = apps.find((a) => a.path === "");
  const first = apps.find((a) => a.path !== "");
  if (first) {
    // Les anciennes adresses à la racine (liens des e-mails déjà envoyés,
    // favoris) mènent à la même page de la première app, sauf si le portail
    // a une page du même nom.
    const taken = new Set(portal ? portal.routes : []);
    const legacy = first.routes
      .filter((route) => !taken.has(route))
      .flatMap((route) => [
        `/${route}  /${first.path}/${route}  302`,
        `/${route}/*  /${first.path}/${route}/:splat  302`,
      ]);
    // Sans portail, la racine mène aussi à la première app.
    lines.unshift(...(portal ? [] : [`/  /${first.path}/  302`]), ...legacy);
  }
  return `${lines.join("\n")}\n`;
}

export function assembleSite({ apps = SITE_APPS, root, outDir, build = true }) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const withRoutes = [];
  for (const { dir, path } of apps) {
    const appDir = join(root, dir);
    if (build) {
      execSync("pnpm exec expo export -p web", { cwd: appDir, stdio: "inherit" });
    }
    const dist = join(appDir, "dist");
    if (!existsSync(join(dist, "index.html"))) {
      throw new Error(`${dir} n'est pas construit (dist/index.html manquant)`);
    }
    cpSync(dist, join(outDir, path), { recursive: true });
    withRoutes.push({ path, routes: topLevelRoutes(join(appDir, "src", "app")) });
  }
  writeFileSync(join(outDir, "_redirects"), redirectsFor(withRoutes));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(import.meta.url), "../../..");
  const outDir = join(root, "dist-site");
  assembleSite({ root, outDir, build: !process.argv.includes("--no-build") });
  console.log(`Site assemblé dans ${outDir}`);
}
