import { describe, expect, it } from "vitest";
import { errorText } from "../src/format";

// Textes tels que setupI18n les fusionne : ceux de l'app à la racine, avec ceux du kit.
const texts: Record<string, string> = {
  "errors.too_soon": "Tu viens déjà de pointer. Attends une minute.",
  "kit.errors.generic": "Une erreur est survenue. Réessaie.",
  "kit.errors.forbidden": "Tu n'as pas les droits pour cette action.",
  "kit.errors.invalid_input": "Une valeur n'est pas valide.",
};
const i18n = { exists: (k: string) => k in texts, t: (k: string) => texts[k] ?? k };

describe("messages d'erreur", () => {
  it("affiche le message propre à l'app au lieu du message générique", () => {
    expect(errorText({ message: "too_soon" }, i18n)).toBe(
      "Tu viens déjà de pointer. Attends une minute.",
    );
  });

  it("garde les messages communs du kit", () => {
    expect(
      errorText({ message: "permission denied for function punch", code: "42501" }, i18n),
    ).toBe("Tu n'as pas les droits pour cette action.");
    expect(errorText({ message: "invalid_foo" }, i18n)).toBe("Une valeur n'est pas valide.");
    expect(errorText({ message: "inconnu_ici" }, i18n)).toBe("Une erreur est survenue. Réessaie.");
  });
});
