/**
 * Couleurs communes à toutes les apps Ra Pilot. Seul l'accent change d'une
 * app à l'autre (sa couleur est donnée par le catalogue des apps).
 */

/** Les quatre couleurs d'accent d'une app, pour un mode (clair ou sombre). */
export interface AccentColors {
  accent: string;
  accentPressed: string;
  accentSoft: string;
  onAccent: string;
}

export interface Accent {
  light: AccentColors;
  dark: AccentColors;
}

const neutralLight = {
  background: "#F5F4EF",
  surface: "#FFFFFF",
  surfaceMuted: "#EFEDE6",
  border: "#E3E0D7",
  text: "#15171A",
  textMuted: "#6A6E75",
  warning: "#A35A00",
  warningSoft: "#FBEBD3",
  danger: "#B4321F",
};

const neutralDark: typeof neutralLight = {
  background: "#0E1012",
  surface: "#171A1E",
  surfaceMuted: "#1F2328",
  border: "#2A2F35",
  text: "#F1F2F3",
  textMuted: "#9BA1A8",
  warning: "#F2B35B",
  warningSoft: "#3A2A12",
  danger: "#F07A66",
};

export type Palette = typeof neutralLight & AccentColors;

const HEX = /^#[0-9A-Fa-f]{6}$/;

function checked(colors: AccentColors): AccentColors {
  for (const [name, value] of Object.entries(colors)) {
    if (!HEX.test(value)) throw new Error(`Couleur d'accent invalide (${name}) : ${value}`);
  }
  return colors;
}

/** Palettes claire et sombre d'une app, à partir de ses couleurs d'accent. */
export function createTheme(accent: Accent): { light: Palette; dark: Palette } {
  return {
    light: { ...neutralLight, ...checked(accent.light) },
    dark: { ...neutralDark, ...checked(accent.dark) },
  };
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;
export const font = {
  title: 22,
  body: 16,
  small: 14,
  tiny: 12,
} as const;
