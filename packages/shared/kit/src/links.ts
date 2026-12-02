/**
 * Ouvre une autre app de l'écosystème : la page du site sur le web, le site
 * dans le navigateur du téléphone sur l'app native.
 */
import { Linking, Platform } from "react-native";

const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? "https://ra-pilot.pages.dev";

export function openSitePath(path: string): void {
  if (Platform.OS === "web") window.location.assign(path);
  else void Linking.openURL(`${SITE_URL}${path}`);
}
