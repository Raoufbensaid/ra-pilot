/**
 * Catalogue des apps Ra Pilot : nom, couleur, adresse web et état. Le portail
 * l'utilise pour afficher les apps ; chaque app y lit sa couleur d'accent.
 */

/** Couleur d'une app dans la charte : face, tranche, texte sur la face, texte sur la porcelaine. */
export interface AppAccentColors {
  face: string;
  edge: string;
  ink: string;
  text: string;
}

export interface RaApp {
  id: string;
  name: string;
  /** Phrase courte, en français et en anglais. */
  tagline: { fr: string; en: string };
  /** Nom d'une icône lucide (par ex. « wallet »). */
  icon: string;
  accent: AppAccentColors;
  /** Adresse sur le site Ra Pilot (« / » pour le portail). */
  webPath: string;
  /** Schéma des liens de l'app mobile. */
  scheme: string;
  status: "available" | "soon";
  /** Action rapide proposée par le portail : page de l'app (sans son préfixe) et libellé. */
  quickAction: { path: string; label: { fr: string; en: string } } | null;
}

export const RA_APPS: readonly RaApp[] = [
  {
    id: "pilot",
    name: "Ra Pilot",
    tagline: { fr: "Toutes tes apps, un seul compte.", en: "All your apps, one account." },
    icon: "compass",
    accent: { face: "#2A2F3D", edge: "#141822", ink: "#FFFFFF", text: "#2A2F3D" },
    webPath: "/",
    scheme: "rapilot",
    quickAction: null,
    status: "available",
  },
  {
    id: "budget",
    name: "Ra Budget",
    tagline: { fr: "Ton budget, en toute simplicité.", en: "Your budget, made simple." },
    icon: "wallet",
    accent: { face: "#BDEBDC", edge: "#86D3BA", ink: "#0B6B52", text: "#0B6B52" },
    webPath: "/budget",
    scheme: "rabudget",
    quickAction: { path: "/", label: { fr: "Ajouter une dépense", en: "Add an expense" } },
    status: "available",
  },
  {
    id: "devis",
    name: "Ra Devis",
    tagline: {
      fr: "Tes devis envoyés en un lien, acceptés en un clic.",
      en: "Quotes sent as a link, accepted in one tap.",
    },
    icon: "file-text",
    accent: { face: "#FFE3A3", edge: "#F2C766", ink: "#7A5200", text: "#7A5200" },
    webPath: "/devis",
    scheme: "radevis",
    quickAction: { path: "/quote/edit", label: { fr: "Nouveau devis", en: "New quote" } },
    status: "available",
  },
  {
    id: "sign",
    name: "Ra Sign",
    tagline: { fr: "Fais signer tes documents en ligne.", en: "Get your documents signed online." },
    icon: "pen-tool",
    accent: { face: "#B4C3FF", edge: "#8EA2F0", ink: "#2F47C4", text: "#2F47C4" },
    webPath: "/sign",
    scheme: "rasign",
    quickAction: { path: "/request/new", label: { fr: "Faire signer", en: "Get it signed" } },
    status: "available",
  },
  {
    id: "crm",
    name: "Ra CRM",
    tagline: {
      fr: "Tes clients et tes suivis, au même endroit.",
      en: "Your clients and follow-ups, in one place.",
    },
    icon: "users",
    accent: { face: "#FFB59C", edge: "#EE9478", ink: "#A63A12", text: "#A63A12" },
    webPath: "/crm",
    scheme: "racrm",
    quickAction: { path: "/contact/edit", label: { fr: "Nouveau contact", en: "New contact" } },
    status: "available",
  },
];

export function findApp(id: string): RaApp | undefined {
  return RA_APPS.find((app) => app.id === id);
}

export interface AppGroups {
  /** Apps déjà ouvertes par la personne. */
  active: RaApp[];
  /** Apps disponibles qu'elle n'a pas encore ouvertes. */
  available: RaApp[];
  /** Apps annoncées, pas encore prêtes. */
  soon: RaApp[];
}

/** Tableau de bord du portail : les apps rangées, dans l'ordre du catalogue (sans le portail lui-même). */
export function groupApps(apps: readonly RaApp[], activated: readonly string[]): AppGroups {
  const on = new Set(activated);
  const groups: AppGroups = { active: [], available: [], soon: [] };
  for (const app of apps) {
    if (app.id === "pilot") continue;
    if (app.status === "soon") groups.soon.push(app);
    else if (on.has(app.id)) groups.active.push(app);
    else groups.available.push(app);
  }
  return groups;
}

/** Apps qui proposent une action rapide, dans l'ordre donné. */
export function quickActions(apps: readonly RaApp[]): RaApp[] {
  return apps.filter((app) => app.quickAction !== null);
}
