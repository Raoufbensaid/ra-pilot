import { describe, expect, it } from "vitest";
import { iconSvg, readLucideIcon } from "./make-icons.mjs";

describe("make-icons", () => {
  it("lit le dessin d'une icône lucide", () => {
    const node = readLucideIcon("wallet");
    expect(node.length).toBeGreaterThan(0);
    expect(node[0][0]).toBe("path");
    expect(typeof node[0][1].d).toBe("string");
  });

  it("dessine l'icône au centre d'un carré plein de la couleur de l'app", () => {
    const svg = iconSvg(readLucideIcon("file-text"), { face: "#FFE3A3", ink: "#7A5200" }, 512);
    expect(svg).toContain('width="512" height="512"');
    expect(svg).toContain('<rect width="512" height="512" fill="#FFE3A3"/>');
    expect(svg).toContain('stroke="#7A5200"');
    // Le dessin tient dans la zone sûre des icônes masquables (80 % au centre).
    expect(svg).toContain('transform="translate(128 128) scale(10.6667)"');
    expect(svg).not.toContain("key=");
  });
});
