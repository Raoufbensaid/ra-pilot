/** Copier ou partager un texte, sans dépendance : presse-papiers du navigateur ou partage du téléphone. */
import { Linking, Platform, Share } from "react-native";

export async function copyText(text: string): Promise<boolean> {
  if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  await Share.share({ message: text }).catch(() => undefined);
  return false;
}

export async function shareText(text: string): Promise<void> {
  if (Platform.OS === "web" && typeof navigator !== "undefined" && !navigator.share) {
    await copyText(text);
    return;
  }
  await Share.share({ message: text }).catch(() => undefined);
}

/** Ouvre un document dans un nouvel onglet (web) ou l'app adaptée (téléphone). */
export function openUrl(url: string): void {
  if (Platform.OS === "web") window.open(url, "_blank", "noopener");
  else void Linking.openURL(url);
}
