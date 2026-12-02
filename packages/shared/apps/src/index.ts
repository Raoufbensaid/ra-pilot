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
  {
    id: "time",
    name: "Ra Time",
    tagline: {
      fr: "Tes heures pointées, calculées et validées.",
      en: "Work hours clocked, calculated and approved.",
    },
    icon: "clock",
    accent: { face: "#A8DCF5", edge: "#74C0E6", ink: "#0B5579", text: "#0B5579" },
    webPath: "/time",
    scheme: "ratime",
    status: "available",
    quickAction: { path: "/", label: { fr: "Pointer", en: "Clock in" } },
  },
  {
    id: "expense",
    name: "Ra Expense",
    tagline: {
      fr: "Tes notes de frais, du justificatif au remboursement.",
      en: "Expense reports, from receipt to reimbursement.",
    },
    icon: "receipt",
    accent: { face: "#D9EDA5", edge: "#B8D66E", ink: "#3F5708", text: "#3F5708" },
    webPath: "/expense",
    scheme: "raexpense",
    status: "available",
    quickAction: { path: "/", label: { fr: "Nouvelle note de frais", en: "New expense report" } },
  },
  {
    id: "stock",
    name: "Ra Stock",
    tagline: {
      fr: "Tes produits et tes entrepôts, toujours à jour.",
      en: "Your products and warehouses, always up to date.",
    },
    icon: "package",
    accent: { face: "#EAD9C0", edge: "#D2B993", ink: "#5E3F14", text: "#5E3F14" },
    webPath: "/stock",
    scheme: "rastock",
    status: "available",
    quickAction: { path: "/movements", label: { fr: "Nouveau mouvement", en: "New movement" } },
  },
  {
    id: "project",
    name: "Ra Project",
    tagline: {
      fr: "Tes projets, tâches et échéances au même endroit.",
      en: "Projects, tasks and deadlines in one place.",
    },
    icon: "folder-kanban",
    accent: { face: "#D7C8FF", edge: "#B8A2F2", ink: "#4A2AA8", text: "#4A2AA8" },
    webPath: "/project",
    scheme: "raproject",
    status: "available",
    quickAction: { path: "/mine", label: { fr: "Mes tâches", en: "My tasks" } },
  },
  {
    id: "support",
    name: "Ra Support",
    tagline: {
      fr: "Tes demandes clients, suivies jusqu'à la solution.",
      en: "Customer requests, tracked until solved.",
    },
    icon: "life-buoy",
    accent: { face: "#A7E5E0", edge: "#6FCFC7", ink: "#0A5B56", text: "#0A5B56" },
    webPath: "/support",
    scheme: "rasupport",
    status: "available",
    quickAction: { path: "/", label: { fr: "Voir les demandes", en: "See tickets" } },
  },
  {
    id: "planning",
    name: "Ra Planning",
    tagline: {
      fr: "Les plannings de ton équipe, sans conflit.",
      en: "Your team's schedules, conflict-free.",
    },
    icon: "calendar-range",
    accent: { face: "#FFC8DD", edge: "#F3A0C1", ink: "#93204F", text: "#93204F" },
    webPath: "/planning",
    scheme: "raplanning",
    status: "available",
    quickAction: { path: "/", label: { fr: "Voir le planning", en: "View schedule" } },
  },
  {
    id: "rh",
    name: "Ra RH",
    tagline: {
      fr: "Tes collaborateurs, contrats et congés.",
      en: "Your people, contracts and leave.",
    },
    icon: "id-card",
    accent: { face: "#C9D3E6", edge: "#A2B1CF", ink: "#2E3F66", text: "#2E3F66" },
    webPath: "/rh",
    scheme: "rarh",
    status: "available",
    quickAction: { path: "/leave", label: { fr: "Demander un congé", en: "Request leave" } },
  },
  {
    id: "achats",
    name: "Ra Achats",
    tagline: {
      fr: "Tes achats et fournisseurs, de la demande à la facture.",
      en: "Purchases and suppliers, from request to invoice.",
    },
    icon: "shopping-cart",
    accent: { face: "#F3C6F0", edge: "#E09ADB", ink: "#7A2475", text: "#7A2475" },
    webPath: "/achats",
    scheme: "raachats",
    status: "available",
    quickAction: {
      path: "/requests",
      label: { fr: "Nouvelle demande d'achat", en: "New purchase request" },
    },
  },
  {
    id: "docs",
    name: "Ra Docs",
    tagline: {
      fr: "Tes documents classés, versionnés et partagés.",
      en: "Documents filed, versioned and shared.",
    },
    icon: "folder-open",
    accent: { face: "#DCDAD3", edge: "#BDB9AE", ink: "#45423A", text: "#45423A" },
    webPath: "/docs",
    scheme: "radocs",
    status: "available",
    quickAction: { path: "/", label: { fr: "Ajouter un document", en: "Add a document" } },
  },
  {
    id: "flow",
    name: "Ra Flow",
    tagline: {
      fr: "Tes automatisations entre toutes tes apps.",
      en: "Automations across all your apps.",
    },
    icon: "workflow",
    accent: { face: "#FFB8BE", edge: "#F08891", ink: "#8E1724", text: "#8E1724" },
    webPath: "/flow",
    scheme: "raflow",
    status: "available",
    quickAction: { path: "/approvals", label: { fr: "Mes validations", en: "My approvals" } },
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
