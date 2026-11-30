// Icônes d'installation sur téléphone : pour chaque app du site, l'icône de
// l'app (lucide) au centre d'un carré de sa couleur. Écrit dans apps/<app>/pwa/
// icon-192.png, icon-512.png et apple-touch-icon.png (180 px), que
// assemble-site.mjs copie avec le manifeste.
//
// Le PNG est rendu par Edge ou Chrome en mode invisible (aucune dépendance).
// Lancer : pnpm make:icons   (à relancer seulement si une couleur ou une icône change)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SITE_APPS } from "./assemble-site.mjs";

const ROOT = resolve(fileURLToPath(import.meta.url), "../../..");
const SIZES = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "apple-touch-icon.png", size: 180 },
];
const BROWSERS = [
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];

/**
 * Dessin d'une icône lucide : liste de [balise, attributs] sur une grille de 24.
 * Lu comme des données (texte), sans exécuter le fichier.
 */
export function readLucideIcon(name) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Nom d'icône invalide : ${name}`);
  const file = join(ROOT, "node_modules/lucide-react-native/dist/esm/icons", `${name}.mjs`);
  const source = readFileSync(file, "utf8");
  const shapes = [...source.matchAll(/\[\s*"([a-z]+)",\s*\{([^}]*)\}\s*\]/g)];
  if (shapes.length === 0) throw new Error(`Icône lucide illisible : ${name}`);
  return shapes.map(([, tag, body]) => {
    const attrs = {};
    for (const [, key, text, num] of body.matchAll(/([a-zA-Z-]+):\s*(?:"([^"]*)"|([\d.]+))/g)) {
      if (key !== "key") attrs[key] = text ?? num;
    }
    return [tag, attrs];
  });
}

function attributes(attrs) {
  return Object.entries(attrs)
    .map(([key, value]) => `${key}="${String(value).replace(/"/g, "&quot;")}"`)
    .join(" ");
}

/** SVG carré : fond plein, icône centrée sur la moitié de la largeur (zone sûre). */
export function iconSvg(node, { face, ink }, size) {
  const glyph = size / 2;
  const offset = (size - glyph) / 2;
  const scale = Number((glyph / 24).toFixed(4));
  const shapes = node.map(([tag, attrs]) => `<${tag} ${attributes(attrs)}/>`).join("");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
    `<rect width="${size}" height="${size}" fill="${face}"/>`,
    `<g transform="translate(${offset} ${offset}) scale(${scale})" fill="none" stroke="${ink}"`,
    ` stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</g>`,
    "</svg>",
  ].join("");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const browser = BROWSERS.find((path) => existsSync(path));
  if (!browser) throw new Error("Edge ou Chrome est nécessaire pour rendre les icônes.");
  const work = mkdtempSync(join(tmpdir(), "ra-icons-"));
  try {
    for (const app of SITE_APPS) {
      const out = join(ROOT, app.dir, "pwa");
      mkdirSync(out, { recursive: true });
      const node = readLucideIcon(app.icon);
      for (const { file, size } of SIZES) {
        const page = join(work, `${app.id}-${size}.html`);
        writeFileSync(
          page,
          `<!doctype html><style>html,body{margin:0}</style>${iconSvg(node, app, size)}`,
        );
        execFileSync(browser, [
          "--headless=new",
          "--disable-gpu",
          "--hide-scrollbars",
          "--force-device-scale-factor=1",
          `--window-size=${size},${size}`,
          `--screenshot=${join(out, file)}`,
          pathToFileURL(page).href,
        ]);
      }
      console.log(`${app.name} : icônes écrites dans ${app.dir}/pwa`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
