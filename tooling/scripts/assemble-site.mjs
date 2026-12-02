// Assemble le site Ra Pilot : construit la version web de chaque app et
// regroupe le tout dans dist-site/ (portail à la racine, chaque app sous son
// chemin : /budget, /crm…), avec le fichier _redirects de Cloudflare Pages.
//
// Lancer : pnpm build:site            (construit puis assemble)
//          pnpm build:site --no-build (assemble les dist/ déjà construits)
import { execSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Les apps publiées : dossier source et chemin sur le site ("" = racine). */
// Nom et couleur viennent de la fiche @ra/apps (un test vérifie qu'ils concordent).
export const SITE_APPS = [
  {
    id: "pilot",
    dir: "apps/pilot",
    path: "",
    name: "Ra Pilot",
    face: "#2A2F3D",
    ink: "#FFFFFF",
    icon: "compass",
  },
  {
    id: "budget",
    dir: "apps/budget",
    path: "budget",
    name: "Ra Budget",
    face: "#BDEBDC",
    ink: "#0B6B52",
    icon: "wallet",
  },
  {
    id: "devis",
    dir: "apps/devis",
    path: "devis",
    name: "Ra Devis",
    face: "#FFE3A3",
    ink: "#7A5200",
    icon: "file-text",
  },
  {
    id: "sign",
    dir: "apps/sign",
    path: "sign",
    name: "Ra Sign",
    face: "#B4C3FF",
    ink: "#2F47C4",
    icon: "pen-tool",
  },
  {
    id: "crm",
    dir: "apps/crm",
    path: "crm",
    name: "Ra CRM",
    face: "#FFB59C",
    ink: "#A63A12",
    icon: "users",
  },
  {
    id: "time",
    dir: "apps/time",
    path: "time",
    name: "Ra Time",
    face: "#A8DCF5",
    ink: "#0B5579",
    icon: "clock",
  },
  {
    id: "planning",
    dir: "apps/planning",
    path: "planning",
    name: "Ra Planning",
    face: "#FFC8DD",
    ink: "#93204F",
    icon: "calendar-range",
  },
  {
    id: "rh",
    dir: "apps/rh",
    path: "rh",
    name: "Ra RH",
    face: "#C9D3E6",
    ink: "#2E3F66",
    icon: "id-card",
  },
  {
    id: "expense",
    dir: "apps/expense",
    path: "expense",
    name: "Ra Expense",
    face: "#D9EDA5",
    ink: "#3F5708",
    icon: "receipt",
  },
  {
    id: "stock",
    dir: "apps/stock",
    path: "stock",
    name: "Ra Stock",
    face: "#EAD9C0",
    ink: "#5E3F14",
    icon: "package",
  },
  {
    id: "achats",
    dir: "apps/achats",
    path: "achats",
    name: "Ra Achats",
    face: "#F3C6F0",
    ink: "#7A2475",
    icon: "shopping-cart",
  },
  {
    id: "docs",
    dir: "apps/docs",
    path: "docs",
    name: "Ra Docs",
    face: "#DCDAD3",
    ink: "#45423A",
    icon: "folder-open",
  },
  {
    id: "project",
    dir: "apps/project",
    path: "project",
    name: "Ra Project",
    face: "#D7C8FF",
    ink: "#4A2AA8",
    icon: "folder-kanban",
  },
  {
    id: "support",
    dir: "apps/support",
    path: "support",
    name: "Ra Support",
    face: "#A7E5E0",
    ink: "#0A5B56",
    icon: "life-buoy",
  },
  {
    id: "flow",
    dir: "apps/flow",
    path: "flow",
    name: "Ra Flow",
    face: "#FFB8BE",
    ink: "#8E1724",
    icon: "workflow",
  },
];

/** Fond des écrans (charte : thème clair). */
const PAGE_BACKGROUND = "#EEF0F4";

function basePath(app) {
  return app.path === "" ? "/" : `/${app.path}/`;
}

/**
 * Manifeste web : l'app s'installe sur l'écran d'accueil du téléphone et
 * s'ouvre en plein écran, sur son propre chemin.
 */
export function manifestFor(app) {
  const base = basePath(app);
  return {
    name: app.name,
    short_name: app.name,
    lang: "fr",
    start_url: base,
    scope: base,
    display: "standalone",
    background_color: PAGE_BACKGROUND,
    theme_color: PAGE_BACKGROUND,
    icons: [
      { src: `${base}icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${base}icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${base}icon-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

const INSTALL_MARK = "<!-- ra-install -->";

/** Balises d'installation (manifeste, icône iPhone, plein écran) dans <head>. */
export function addInstallTags(html, app) {
  if (html.includes(INSTALL_MARK)) return html;
  const base = basePath(app);
  const tags = [
    INSTALL_MARK,
    `<link rel="manifest" href="${base}manifest.webmanifest">`,
    `<link rel="apple-touch-icon" href="${base}apple-touch-icon.png">`,
    `<meta name="theme-color" content="${PAGE_BACKGROUND}">`,
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
    `<meta name="apple-mobile-web-app-title" content="${app.name}">`,
  ].join("\n");
  if (!html.includes("</head>")) throw new Error("index.html sans </head>");
  return html.replace("</head>", `${tags}\n</head>`);
}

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
 * Pages du premier niveau qui ont des sous-pages (dossiers, groupes compris) :
 * seules celles-ci ont besoin d'une règle « /page/* ». Cloudflare Pages
 * n'accepte que 100 règles avec étoile ; les autres règles sont ignorées.
 */
export function nestedRoutes(appRoutesDir) {
  const found = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const name = entry.name;
      if (!entry.isDirectory() || name.startsWith("_") || name.startsWith(".")) continue;
      if (/^\(.+\)$/.test(name)) walk(join(dir, name));
      else found.add(name);
    }
  };
  walk(appRoutesDir);
  return [...found].sort();
}

/**
 * Copies de la page d'accueil d'une app, une par page (« time/sheet/index.html ») :
 * un rechargement ou un lien direct trouve un vrai fichier, sans règle. Cloudflare
 * n'applique que 100 règles _redirects, trop peu pour toutes les pages des apps.
 */
export function pageCopies(path, routes) {
  return routes.map((route) =>
    path === "" ? `${route}/index.html` : `${path}/${route}/index.html`,
  );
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
  for (const { path, routes, nested } of apps) {
    if (!VALID_PATH.test(path)) throw new Error(`Chemin d'app invalide : ${path}`);
    const prefix = path === "" ? "" : `/${path}`;
    for (const route of routes) {
      if (!VALID_ROUTE.test(route) || RESERVED.has(route)) {
        throw new Error(`Route invalide pour ${prefix || "/"} : ${route}`);
      }
      // La page elle-même est un fichier (pageCopies) ; seules ses sous-adresses
      // (« /docs/s/<jeton> ») passent par une règle. Sans liste « nested »,
      // chaque page est supposée en avoir.
      if (!nested || nested.includes(route)) lines.push(`${prefix}/${route}/*  ${prefix}/  200`);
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
  for (const app of apps) {
    const { dir, path } = app;
    const appDir = join(root, dir);
    if (build) {
      execSync("pnpm exec expo export -p web", { cwd: appDir, stdio: "inherit" });
    }
    const dist = join(appDir, "dist");
    if (!existsSync(join(dist, "index.html"))) {
      throw new Error(`${dir} n'est pas construit (dist/index.html manquant)`);
    }
    const target = join(outDir, path);
    cpSync(dist, target, { recursive: true });
    if (app.name) {
      // Installation sur téléphone : icônes, manifeste et balises dans <head>.
      const icons = join(appDir, "pwa");
      if (!existsSync(join(icons, "icon-512.png"))) {
        throw new Error(`${dir} : icônes manquantes (pnpm make:icons)`);
      }
      cpSync(icons, target, { recursive: true });
      const manifest = `${JSON.stringify(manifestFor(app), null, 2)}\n`;
      writeFileSync(join(target, "manifest.webmanifest"), manifest);
      const index = join(target, "index.html");
      writeFileSync(index, addInstallTags(readFileSync(index, "utf8"), app));
    }
    const routesDir = join(appDir, "src", "app");
    const routes = topLevelRoutes(routesDir);
    const html = readFileSync(join(target, "index.html"));
    for (const rel of pageCopies(path, routes)) {
      const file = join(outDir, rel);
      if (existsSync(file)) throw new Error(`${rel} existe déjà : une page masquerait un fichier`);
      mkdirSync(join(file, ".."), { recursive: true });
      writeFileSync(file, html);
    }
    withRoutes.push({ path, routes, nested: nestedRoutes(routesDir) });
  }
  writeFileSync(join(outDir, "_redirects"), redirectsFor(withRoutes));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(import.meta.url), "../../..");
  const outDir = join(root, "dist-site");
  assembleSite({ root, outDir, build: !process.argv.includes("--no-build") });
  console.log(`Site assemblé dans ${outDir}`);
}
