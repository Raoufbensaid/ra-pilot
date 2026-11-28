import { type Language, setupI18n } from "@ra/i18n";
import { en } from "./en";
import { fr } from "./fr";

export type { Language };

/** Textes de Ra Budget, ajoutés aux textes communs de Ra Pilot (connexion…). */
export const language: Language = setupI18n({ fr, en });
