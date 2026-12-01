import { describe, expect, it } from "vitest";
import {
  formatBytes,
  isSafeSignaturePath,
  MAX_FILE_BYTES,
  needsFollowUp,
  requestState,
  shortHash,
  strokesToPath,
  validateRequest,
} from "../src";

describe("requestState", () => {
  it("une demande en attente expire après sa date limite", () => {
    expect(requestState("sent", "2026-12-10", "2026-12-10")).toBe("sent");
    expect(requestState("sent", "2026-12-10", "2026-12-11")).toBe("expired");
    expect(requestState("signed", "2026-12-10", "2026-12-11")).toBe("signed");
    expect(requestState("declined", "2026-12-10", "2026-12-11")).toBe("declined");
    expect(requestState("canceled", "2026-12-10", "2026-12-11")).toBe("canceled");
  });
});

describe("needsFollowUp", () => {
  const base = { status: "sent" as const, expiresOn: "2026-12-30" };
  it("à relancer : envoyée depuis plus de 7 jours", () => {
    expect(needsFollowUp({ ...base, sentOn: "2026-11-23" }, "2026-12-01")).toBe(true);
    expect(needsFollowUp({ ...base, sentOn: "2026-11-24" }, "2026-12-01")).toBe(false);
  });
  it("à relancer : date limite dans 3 jours ou moins", () => {
    expect(
      needsFollowUp({ ...base, sentOn: "2026-12-01", expiresOn: "2026-12-04" }, "2026-12-01"),
    ).toBe(true);
    expect(
      needsFollowUp({ ...base, sentOn: "2026-12-01", expiresOn: "2026-12-05" }, "2026-12-01"),
    ).toBe(false);
  });
  it("jamais pour une demande signée, refusée, annulée ou expirée", () => {
    expect(
      needsFollowUp(
        { status: "signed", sentOn: "2026-11-01", expiresOn: "2026-12-30" },
        "2026-12-01",
      ),
    ).toBe(false);
    expect(
      needsFollowUp({ ...base, sentOn: "2026-11-01", expiresOn: "2026-11-30" }, "2026-12-01"),
    ).toBe(false);
  });
});

describe("validateRequest", () => {
  const ok = {
    title: "Contrat",
    signerName: "Paul",
    signerEmail: "",
    fileBytes: 1000,
    fileType: "application/pdf",
    expiresOn: "2026-12-15",
  };
  it("accepte une demande complète", () => {
    expect(validateRequest(ok, "2026-12-01")).toEqual([]);
  });
  it("refuse ce qui manque ou ne va pas", () => {
    expect(validateRequest({ ...ok, title: " " }, "2026-12-01")).toEqual(["title_missing"]);
    expect(validateRequest({ ...ok, signerName: "" }, "2026-12-01")).toEqual(["signer_missing"]);
    expect(validateRequest({ ...ok, signerEmail: "paul@" }, "2026-12-01")).toEqual([
      "email_invalid",
    ]);
    expect(validateRequest({ ...ok, fileBytes: 0 }, "2026-12-01")).toEqual(["file_missing"]);
    expect(validateRequest({ ...ok, fileBytes: MAX_FILE_BYTES + 1 }, "2026-12-01")).toEqual([
      "file_too_big",
    ]);
    expect(validateRequest({ ...ok, fileType: "image/png" }, "2026-12-01")).toEqual([
      "file_not_pdf",
    ]);
    expect(validateRequest({ ...ok, expiresOn: "2026-11-30" }, "2026-12-01")).toEqual([
      "date_invalid",
    ]);
  });
});

describe("signature dessinée", () => {
  it("transforme des traits en chemin SVG, coordonnées arrondies", () => {
    expect(
      strokesToPath([
        [
          { x: 10.4, y: 20.6 },
          { x: 30, y: 40 },
        ],
        [{ x: 5, y: 5 }],
      ]),
    ).toBe("M10 21 L30 40 M5 5 L5 5");
  });
  it("un chemin vide n'est pas une signature", () => {
    expect(strokesToPath([])).toBe("");
  });
  it("n'accepte que des chemins simples (aucun code)", () => {
    expect(isSafeSignaturePath("M10 21 L30 40 M5 5 L5 5")).toBe(true);
    expect(isSafeSignaturePath("")).toBe(false);
    expect(isSafeSignaturePath('M0 0"/><script>')).toBe(false);
    expect(isSafeSignaturePath(`M0 0 ${"L1 1 ".repeat(20000)}`)).toBe(false);
  });
});

describe("affichage", () => {
  it("taille de fichier lisible", () => {
    expect(formatBytes(900, "fr")).toBe("900 o");
    expect(formatBytes(2048, "fr")).toBe("2 Ko");
    expect(formatBytes(1572864, "fr")).toBe("1,5 Mo");
    expect(formatBytes(1572864, "en")).toBe("1.5 MB");
  });
  it("empreinte courte par groupes de 4", () => {
    expect(shortHash("a1b2c3d4e5f6a7b8c9d0")).toBe("a1b2 c3d4 e5f6 a7b8 …");
  });
});
