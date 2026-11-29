import { describe, expect, it } from "vitest";
import { fontFamily, fontForWeight } from "../src/fonts";

describe("fontForWeight", () => {
  it("donne la police Space Grotesk de la graisse, jamais au-delà de 600", () => {
    expect(fontForWeight(undefined)).toBe(fontFamily.regular);
    expect(fontForWeight("300")).toBe(fontFamily.light);
    expect(fontForWeight("400")).toBe(fontFamily.regular);
    expect(fontForWeight("normal")).toBe(fontFamily.regular);
    expect(fontForWeight("500")).toBe(fontFamily.medium);
    expect(fontForWeight("600")).toBe(fontFamily.semibold);
    expect(fontForWeight("800")).toBe(fontFamily.semibold);
    expect(fontForWeight("bold")).toBe(fontFamily.semibold);
    expect(fontForWeight(700)).toBe(fontFamily.semibold);
  });
});
