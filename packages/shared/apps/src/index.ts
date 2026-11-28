/**
 * Catalogue des apps Ra Pilot : nom, couleur, adresse web et état. Le portail
 * l'utilise pour afficher les apps ; chaque app y lit sa couleur d'accent.
 */

export interface AppAccentColors {
  accent: string;
  accentPressed: string;
  accentSoft: string;
  onAccent: string;
}

export interface RaApp {
  id: string;
  name: string;
  /** Phrase courte, en français et en anglais. */
  tagline: { fr: string; en: string };
  /** Nom d'une icône lucide (par ex. « wallet »). */
  icon: string;
  accent: { light: AppAccentColors; dark: AppAccentColors };
  /** Adresse sur le site Ra Pilot (« / » pour le portail). */
  webPath: string;
  /** Schéma des liens de l'app mobile. */
  scheme: string;
  status: "available" | "soon";
}

export const RA_APPS: readonly RaApp[] = [
  {
    id: "pilot",
    name: "Ra Pilot",
    tagline: { fr: "Toutes tes apps, un seul compte.", en: "All your apps, one account." },
    icon: "compass",
    accent: {
      light: {
        accent: "#4F46B8",
        accentPressed: "#3F3896",
        accentSoft: "#E6E4F7",
        onAccent: "#FFFFFF",
      },
      dark: {
        accent: "#9D97F0",
        accentPressed: "#8781DB",
        accentSoft: "#24223F",
        onAccent: "#0D0B1F",
      },
    },
    webPath: "/",
    scheme: "rapilot",
    status: "available",
  },
  {
    id: "budget",
    name: "Ra Budget",
    tagline: { fr: "Ton budget, en toute simplicité.", en: "Your budget, made simple." },
    icon: "wallet",
    accent: {
      light: {
        accent: "#0E7C66",
        accentPressed: "#0B6654",
        accentSoft: "#DDF0EA",
        onAccent: "#FFFFFF",
      },
      dark: {
        accent: "#3CC9A4",
        accentPressed: "#31AD8C",
        accentSoft: "#12352C",
        onAccent: "#06140F",
      },
    },
    webPath: "/budget",
    scheme: "rabudget",
    status: "available",
  },
  {
    id: "devis",
    name: "Ra Devis",
    tagline: {
      fr: "Tes devis et factures, sans prise de tête.",
      en: "Quotes and invoices, hassle-free.",
    },
    icon: "file-text",
    accent: {
      light: {
        accent: "#1C64B5",
        accentPressed: "#16508F",
        accentSoft: "#DCE8F6",
        onAccent: "#FFFFFF",
      },
      dark: {
        accent: "#6AA6EE",
        accentPressed: "#5590D8",
        accentSoft: "#14263D",
        onAccent: "#06111F",
      },
    },
    webPath: "/devis",
    scheme: "radevis",
    status: "soon",
  },
  {
    id: "sign",
    name: "Ra Sign",
    tagline: { fr: "Fais signer tes documents en ligne.", en: "Get your documents signed online." },
    icon: "pen-tool",
    accent: {
      light: {
        accent: "#8E3B8A",
        accentPressed: "#73306F",
        accentSoft: "#F1E1F0",
        onAccent: "#FFFFFF",
      },
      dark: {
        accent: "#D78AD2",
        accentPressed: "#C075BB",
        accentSoft: "#33182F",
        onAccent: "#1A0818",
      },
    },
    webPath: "/sign",
    scheme: "rasign",
    status: "soon",
  },
  {
    id: "crm",
    name: "Ra CRM",
    tagline: {
      fr: "Tes clients et tes suivis, au même endroit.",
      en: "Your clients and follow-ups, in one place.",
    },
    icon: "users",
    accent: {
      light: {
        accent: "#0F6E8C",
        accentPressed: "#0C5970",
        accentSoft: "#D9EDF3",
        onAccent: "#FFFFFF",
      },
      dark: {
        accent: "#5CC0DE",
        accentPressed: "#47A9C7",
        accentSoft: "#11303A",
        onAccent: "#04161C",
      },
    },
    webPath: "/crm",
    scheme: "racrm",
    status: "soon",
  },
];

export function findApp(id: string): RaApp | undefined {
  return RA_APPS.find((app) => app.id === id);
}
