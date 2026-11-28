import { describe, expect, it } from "vitest";
import { type Accent, createTheme } from "../src/palette";

// Palette de Ra Budget avant Ra Pilot : elle doit rester identique.
const budgetAccent: Accent = {
  light: {
    accent: "#0E7C66",
    accentPressed: "#0B6654",
    accentSoft: "#DDF0EA",
    onAccent: "#FFFFFF",
  },
  dark: { accent: "#3CC9A4", accentPressed: "#31AD8C", accentSoft: "#12352C", onAccent: "#06140F" },
};

describe("createTheme", () => {
  it("redonne exactement la palette actuelle de Ra Budget", () => {
    const theme = createTheme(budgetAccent);
    expect(theme.light).toEqual({
      background: "#F5F4EF",
      surface: "#FFFFFF",
      surfaceMuted: "#EFEDE6",
      border: "#E3E0D7",
      text: "#15171A",
      textMuted: "#6A6E75",
      accent: "#0E7C66",
      accentPressed: "#0B6654",
      accentSoft: "#DDF0EA",
      onAccent: "#FFFFFF",
      warning: "#A35A00",
      warningSoft: "#FBEBD3",
      danger: "#B4321F",
    });
    expect(theme.dark).toEqual({
      background: "#0E1012",
      surface: "#171A1E",
      surfaceMuted: "#1F2328",
      border: "#2A2F35",
      text: "#F1F2F3",
      textMuted: "#9BA1A8",
      accent: "#3CC9A4",
      accentPressed: "#31AD8C",
      accentSoft: "#12352C",
      onAccent: "#06140F",
      warning: "#F2B35B",
      warningSoft: "#3A2A12",
      danger: "#F07A66",
    });
  });

  it("change seulement l'accent d'une app à l'autre", () => {
    const other = createTheme({
      light: {
        accent: "#3355CC",
        accentPressed: "#2244AA",
        accentSoft: "#E0E7FA",
        onAccent: "#FFFFFF",
      },
      dark: {
        accent: "#8FA8FF",
        accentPressed: "#7A93EA",
        accentSoft: "#1B2440",
        onAccent: "#0A0F1F",
      },
    });
    const budget = createTheme(budgetAccent);
    expect(other.light.accent).toBe("#3355CC");
    expect(other.dark.accentSoft).toBe("#1B2440");
    expect({ ...other.light, accent: "", accentPressed: "", accentSoft: "", onAccent: "" }).toEqual(
      {
        ...budget.light,
        accent: "",
        accentPressed: "",
        accentSoft: "",
        onAccent: "",
      },
    );
  });

  it("refuse une couleur mal écrite", () => {
    expect(() =>
      createTheme({ ...budgetAccent, light: { ...budgetAccent.light, accent: "vert" } }),
    ).toThrow();
  });
});
