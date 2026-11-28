import { getLocales } from "expo-localization";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { commonTexts, mergeTexts } from "./texts";

export { type CommonMessages, commonTexts, mergeTexts } from "./texts";

export type Language = "fr" | "en";

/** Langue de l'appareil : anglais si l'appareil est en anglais, sinon français. */
export function deviceLanguage(): Language {
  return getLocales()[0]?.languageCode === "en" ? "en" : "fr";
}

/**
 * Prépare les traductions d'une app : textes communs (connexion…) plus les
 * siens. À appeler une fois, au démarrage de l'app.
 */
export function setupI18n<A extends object>(texts: { fr: A; en: A }): Language {
  const language = deviceLanguage();
  i18n.use(initReactI18next).init({
    resources: {
      fr: { translation: mergeTexts(commonTexts.fr, texts.fr) },
      en: { translation: mergeTexts(commonTexts.en, texts.en) },
    },
    lng: language,
    fallbackLng: "fr",
    interpolation: { escapeValue: false },
  });
  return language;
}

export { i18n };
