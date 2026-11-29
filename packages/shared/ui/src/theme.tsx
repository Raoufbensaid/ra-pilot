import { createContext, type ReactNode, useContext, useMemo } from "react";
import { type Accent, createTheme, type Palette } from "./palette";

const ThemeContext = createContext<Palette | null>(null);

/** Donne à toute l'app ses couleurs (thème clair seul, couleur de l'app). */
export function ThemeProvider({ accent, children }: { accent: Accent; children: ReactNode }) {
  const theme = useMemo(() => createTheme(accent), [accent]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

/** Palette de l'app. */
export function useTheme(): Palette {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("useTheme : ThemeProvider manquant autour de l'app");
  return theme;
}
