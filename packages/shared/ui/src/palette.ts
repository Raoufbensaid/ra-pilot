/**
 * Couleurs de la charte du portfolio, communes à toutes les apps Ra Pilot.
 * Un seul thème, clair. Seule la couleur de l'app change d'une app à l'autre
 * (elle vient du catalogue des apps) ; le bouton principal reste ardoise.
 */

/** Couleur d'une app : sa face, sa tranche, le texte posé dessus, et sa couleur de texte sur la porcelaine. */
export interface AccentColors {
  face: string;
  edge: string;
  ink: string;
  text: string;
}

export type Accent = AccentColors;

/** Familles de couleur de la charte (pastilles-cubes, catégories). */
export type Tone = "mint" | "honey" | "peri" | "clay" | "slate";

export const TONES: Record<Tone, { face: string; edge: string; ink: string }> = {
  mint: { face: "#BDEBDC", edge: "#86D3BA", ink: "#0B6B52" },
  honey: { face: "#FFE3A3", edge: "#F2C766", ink: "#7A5200" },
  peri: { face: "#B4C3FF", edge: "#8EA2F0", ink: "#2F47C4" },
  clay: { face: "#FFB59C", edge: "#EE9478", ink: "#A63A12" },
  slate: { face: "#2A2F3D", edge: "#141822", ink: "#FFFFFF" },
};

const neutral = {
  background: "#EEF0F4",
  surface: "#FFFFFF",
  edge: "#D9DDE6",
  text: "#161922",
  textSecondary: "#4B5263",
  // Textes d'aide et descriptions : ink-2 (6,9:1), lisible même petit.
  textMuted: "#4B5263",
  // ink-3 (4,0:1) : seconde ligne des grands titres et métadonnées en 500 seulement.
  textFaint: "#6E7586",
  border: "rgba(22, 25, 34, 0.10)",
  line2: "rgba(22, 25, 34, 0.18)",
  onAccent: "#FFFFFF",
  primary: "#2A2F3D",
  primaryEdge: "#141822",
  onPrimary: "#FFFFFF",
  okBg: "#DDF5E6",
  okInk: "#155C33",
  okEdge: "#B5E3C6",
  okDot: "#22A355",
  focus: "#2F47C4",
  warning: "#A35A00",
  warningSoft: "#FBEBD3",
  danger: "#B4321F",
};

export type Palette = typeof neutral & {
  accent: string;
  accentSoft: string;
  accentEdge: string;
  onAccentSoft: string;
};

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** Palette d'une app, à partir de sa couleur. */
export function createTheme(accent: Accent): Palette {
  for (const [name, value] of Object.entries(accent)) {
    if (!HEX.test(value)) throw new Error(`Couleur d'app invalide (${name}) : ${value}`);
  }
  return {
    ...neutral,
    accent: accent.text,
    accentSoft: accent.face,
    accentEdge: accent.edge,
    onAccentSoft: accent.ink,
  };
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { xs: 6, sm: 9, md: 14, lg: 20, pill: 999 } as const;
export const font = {
  title: 22,
  body: 16,
  small: 14,
  tiny: 12,
} as const;
