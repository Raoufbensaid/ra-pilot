import { createContext, type ReactNode, useContext, useMemo } from "react";
import { useColorScheme } from "react-native";
import { type Accent, createTheme, type Palette } from "./palette";

const ThemeContext = createContext<{ light: Palette; dark: Palette } | null>(null);

/** Donne à toute l'app ses couleurs (accent de l'app, mode clair ou sombre). */
export function ThemeProvider({ accent, children }: { accent: Accent; children: ReactNode }) {
  const theme = useMemo(() => createTheme(accent), [accent]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

/** Palette du mode actuel (clair ou sombre). */
export function useTheme(): Palette {
  const theme = useContext(ThemeContext);
  const scheme = useColorScheme();
  if (!theme) throw new Error("useTheme : ThemeProvider manquant autour de l'app");
  return scheme === "dark" ? theme.dark : theme.light;
}
