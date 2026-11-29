import { describe, expect, it } from "vitest";
import { contrastRatio } from "../src/contrast";
import { type Accent, createTheme, TONES } from "../src/palette";

// Couleur de Ra Budget dans la charte du portfolio : menthe.
const menthe: Accent = { face: "#BDEBDC", edge: "#86D3BA", ink: "#0B6B52", text: "#0B6B52" };

describe("createTheme", () => {
  it("donne une seule palette claire aux couleurs de la charte", () => {
    expect(createTheme(menthe)).toEqual({
      background: "#EEF0F4",
      surface: "#FFFFFF",
      edge: "#D9DDE6",
      text: "#161922",
      textSecondary: "#4B5263",
      textMuted: "#4B5263",
      textFaint: "#6E7586",
      border: "rgba(22, 25, 34, 0.10)",
      line2: "rgba(22, 25, 34, 0.18)",
      accent: "#0B6B52",
      accentSoft: "#BDEBDC",
      accentEdge: "#86D3BA",
      onAccentSoft: "#0B6B52",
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
    });
  });

  it("refuse une couleur mal écrite", () => {
    expect(() => createTheme({ ...menthe, face: "vert" })).toThrow();
  });
});

describe("contrastes", () => {
  it("garde les textes lisibles sur leur fond", () => {
    expect(contrastRatio("#161922", "#EEF0F4")).toBeGreaterThan(15);
    // Textes d'aide (textMuted = ink-2) lisibles même petits sur la porcelaine.
    expect(contrastRatio(createTheme(menthe).textMuted, "#EEF0F4")).toBeGreaterThanOrEqual(4.5);
    // Pervenche (4,3:1) et argile (3,8:1) : encre réservée aux textes en 500
    // d'au moins 15 px (seuil AA des grands textes : 3:1).
    const largeOnly = ["peri", "clay"];
    for (const [name, tone] of Object.entries(TONES)) {
      const min = largeOnly.includes(name) ? 3 : 4.5;
      expect(contrastRatio(tone.ink, tone.face)).toBeGreaterThanOrEqual(min);
    }
    expect(contrastRatio("#FFFFFF", "#2A2F3D")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(TONES.peri.ink, TONES.peri.face)).toBeGreaterThanOrEqual(4.2);
  });
});
