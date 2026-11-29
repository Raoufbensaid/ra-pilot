/**
 * Retour au portail Ra Pilot : la racine du site sur le web, l'app Ra Pilot
 * sur le téléphone (ou le site si elle n'est pas installée).
 */
import { findApp } from "@ra/apps";
import * as Linking from "expo-linking";
import { Platform } from "react-native";

const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? "https://ra-budget.pages.dev";

export async function openPilot(): Promise<void> {
  const pilot = findApp("pilot");
  const path = pilot?.webPath ?? "/";
  if (Platform.OS === "web") {
    window.location.assign(path);
    return;
  }
  const native = `${pilot?.scheme ?? "rapilot"}://`;
  if (await Linking.canOpenURL(native).catch(() => false)) {
    await Linking.openURL(native);
    return;
  }
  await Linking.openURL(`${SITE_URL}${path}`);
}
