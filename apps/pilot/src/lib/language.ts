/**
 * Langue choisie dans les Paramètres du portail, gardée sur l'appareil.
 * Sans choix, c'est la langue de l'appareil (voir @ra/i18n).
 */

import { i18n, type Language } from "@ra/i18n";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "ra.language";

export async function restoreLanguage(): Promise<void> {
  const saved = await AsyncStorage.getItem(KEY).catch(() => null);
  if (saved === "fr" || saved === "en") await i18n.changeLanguage(saved);
}

export async function chooseLanguage(lang: Language): Promise<void> {
  await i18n.changeLanguage(lang);
  await AsyncStorage.setItem(KEY, lang).catch(() => undefined);
}

export function currentLanguage(): Language {
  return i18n.language === "en" ? "en" : "fr";
}
