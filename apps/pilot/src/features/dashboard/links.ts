/** Où mène chaque action : la bonne page de Ra Budget, sur le web ou le téléphone. */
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

/** Ouvre une page de Ra Budget : sur le site, ou dans l'app si elle est installée. */
export async function openBudgetPath(path: string): Promise<void> {
  if (Platform.OS === "web") {
    window.location.assign(`/budget${path}`);
    return;
  }
  const native = `rabudget:/${path}`;
  if (await Linking.canOpenURL(native).catch(() => false)) {
    await Linking.openURL(native);
    return;
  }
  await Linking.openURL(`${SITE_URL}/budget${path}`);
}
