import { describe, expect, it } from "vitest";
import { pressStyle, shadow, slab } from "../src/shadows";

describe("ombres de la touche", () => {
  it("reprennent exactement la charte", () => {
    expect(shadow.block).toBe(
      "0 1px 0 rgba(255, 255, 255, 0.9) inset, 0 6px 0 -1px #D9DDE6, 0 22px 40px -22px rgba(22, 25, 34, 0.35)",
    );
    expect(shadow.blockLow).toBe(
      "0 1px 0 rgba(255, 255, 255, 0.9) inset, 0 3px 0 -1px #D9DDE6, 0 10px 18px -12px rgba(22, 25, 34, 0.3)",
    );
    expect(shadow.blockPrimary).toBe(
      "0 1px 0 rgba(255, 255, 255, 0.15) inset, 0 5px 0 0 #141822, 0 18px 30px -16px rgba(22, 25, 34, 0.6)",
    );
    expect(shadow.blockPressed).toBe("0 1px 0 0 #D9DDE6, 0 0 0 1px rgba(22, 25, 34, 0.10)");
  });

  it("slab change seulement la couleur et la hauteur de la tranche", () => {
    expect(slab("#86D3BA", 6)).toContain("0 6px 0 -1px #86D3BA");
    expect(slab("#86D3BA", 3)).toContain("0 3px 0 -1px #86D3BA");
    expect(slab("#D9DDE6", 6)).toBe(shadow.block);
  });

  it("la pression descend de 4 px, sauf en mouvement réduit", () => {
    expect(pressStyle(true, false)).toEqual({ transform: [{ translateY: 4 }] });
    expect(pressStyle(true, true)).toEqual({});
    expect(pressStyle(false, false)).toEqual({});
  });
});
