import { describe, expect, it } from "vitest";
import { base64ToBytes, randomName } from "../src/format";

describe("fichiers sur téléphone", () => {
  it("décode le base64 d'une photo en octets", () => {
    expect([...base64ToBytes("UmE=")]).toEqual([82, 97]);
  });

  it("donne des noms de fichiers uniques, sans crypto.randomUUID (absent sur téléphone)", () => {
    const names = new Set(Array.from({ length: 200 }, () => randomName()));
    expect(names.size).toBe(200);
    for (const n of names) expect(n).toMatch(/^[a-z0-9]{16,}$/);
  });
});
