import { describe, expect, it } from "vitest";
import { fontFamily, textStyles } from "../src/fonts";

describe("textStyles", () => {
  it("suit la charte : titres en 300, chiffres tabulaires, rien au-delà de 600", () => {
    expect(textStyles.display.fontFamily).toBe(fontFamily.light);
    expect(textStyles.display.fontSize).toBe(38);
    expect(textStyles.display.letterSpacing).toBeCloseTo(-0.045 * 38);
    expect(textStyles.title.fontFamily).toBe(fontFamily.light);
    expect(textStyles.body.fontFamily).toBe(fontFamily.regular);
    expect(textStyles.label.fontFamily).toBe(fontFamily.medium);
    expect(textStyles.meta.fontVariant).toContain("tabular-nums");
    for (const style of Object.values(textStyles)) {
      expect(Object.values(fontFamily)).toContain(style.fontFamily);
      expect("fontWeight" in style).toBe(false);
    }
  });
});
