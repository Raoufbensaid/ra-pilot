/** Où mène chaque action : la bonne page de l'app, sur le web ou le téléphone. */
import * as Linking from "expo-linking";
import { Platform } from "react-native";
import type { DashboardAction } from "./api";

const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? "https://ra-pilot.pages.dev";

/** Chemin de la page dans Ra Budget (sans le préfixe /budget). */
export function actionPath(action: DashboardAction): string {
  if (action.kind === "team_invitation") return "/teams";
  if (action.kind === "expense_to_approve" && action.expenseId) {
    return `/teams/${action.teamId}/expenses/${action.expenseId}`;
  }
  return `/teams/${action.teamId}`;
}

/** Ouvre une page d'une app (« budget », « devis »…) : sur le site, ou dans l'app installée. */
export async function openAppPath(
  app: "budget" | "devis" | "crm" | "sign",
  path: string,
): Promise<void> {
  if (Platform.OS === "web") {
    window.location.assign(`/${app}${path}`);
    return;
  }
  const native = `ra${app}:/${path}`;
  if (await Linking.canOpenURL(native).catch(() => false)) {
    await Linking.openURL(native);
    return;
  }
  await Linking.openURL(`${SITE_URL}/${app}${path}`);
}

/** Ouvre une page de Ra Budget. */
export function openBudgetPath(path: string): Promise<void> {
  return openAppPath("budget", path);
}
