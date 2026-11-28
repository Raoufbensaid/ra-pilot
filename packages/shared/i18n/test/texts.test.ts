import { describe, expect, it } from "vitest";
import { commonTexts, mergeTexts } from "../src/texts";

function keys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe("textes communs", () => {
  it("existent en français et en anglais, avec les mêmes clés", () => {
    expect(keys(commonTexts.en).sort()).toEqual(keys(commonTexts.fr).sort());
    expect(keys(commonTexts.fr)).toContain("auth.signIn");
    expect(keys(commonTexts.fr)).toContain("auth.errors.network");
  });
});

describe("mergeTexts", () => {
  it("ajoute les textes de l'app aux textes communs", () => {
    const merged = mergeTexts(commonTexts.fr, { tabs: { add: "Ajouter" } });
    expect(merged.tabs.add).toBe("Ajouter");
    expect(merged.auth.signIn).toBe(commonTexts.fr.auth.signIn);
  });

  it("n'écrase jamais un texte de l'app", () => {
    const merged = mergeTexts(commonTexts.fr, {
      auth: { tagline: "Ton budget, en toute simplicité." },
    });
    expect(merged.auth.tagline).toBe("Ton budget, en toute simplicité.");
    expect(merged.auth.errors.generic).toBe(commonTexts.fr.auth.errors.generic);
  });

  it("ne modifie pas les textes communs", () => {
    const before = JSON.stringify(commonTexts.fr);
    mergeTexts(commonTexts.fr, { auth: { signIn: "Entrer" } });
    expect(JSON.stringify(commonTexts.fr)).toBe(before);
  });
});
