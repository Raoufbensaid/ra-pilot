import { describe, expect, it } from "vitest";
import { CATEGORY_IDS, categoryTone } from "../src/categories";

describe("categoryTone", () => {
  it("donne une famille de couleur à chaque catégorie", () => {
    const tones = ["mint", "honey", "peri", "clay", "slate"];
    for (const id of CATEGORY_IDS) expect(tones).toContain(categoryTone(id));
    expect(CATEGORY_IDS).toHaveLength(18);
    expect(categoryTone("alimentation")).toBe("mint");
    expect(categoryTone("logement")).toBe("honey");
    expect(categoryTone("transport")).toBe("peri");
    expect(categoryTone("loisirs")).toBe("clay");
    expect(categoryTone("autre")).toBe("slate");
  });
});
