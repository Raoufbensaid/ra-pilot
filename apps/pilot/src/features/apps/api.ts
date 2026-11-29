/**
 * Données du portail : les apps ouvertes par la personne (pilot.my_apps) et le
 * résumé de Ra Budget (budget.pilot_summary : des totaux, jamais le détail).
 */
import type { RaApp } from "@ra/apps";
import { useSession } from "@ra/auth";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { Platform } from "react-native";
import { supabase } from "@/lib/supabase";

/** Adresse du site quand l'app n'est pas installée sur le téléphone. */
const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? "https://ra-budget.pages.dev";

export interface BudgetSummary {
  monthCents: number;
  pendingTeams: number;
  actionsWaiting: number;
}

/** Identifiants des apps déjà ouvertes par la personne connectée. */
export function useMyApps() {
  const userId = useSession().session?.user.id ?? null;
  return useQuery({
    queryKey: ["my-apps", userId],
    enabled: userId !== null,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase.rpc("my_apps");
      if (error) throw error;
      return ((data ?? []) as { app_id: string }[]).map((r) => r.app_id);
    },
  });
}

/** Totaux du mois de Ra Budget, seulement si l'app est activée. */
export function useBudgetSummary(enabled: boolean) {
  const userId = useSession().session?.user.id ?? null;
  return useQuery({
    queryKey: ["budget-summary", userId],
    enabled: enabled && userId !== null,
    queryFn: async (): Promise<BudgetSummary> => {
      const { data, error } = await supabase.schema("budget").rpc("pilot_summary");
      if (error) throw error;
      const d = (data ?? {}) as Record<string, number>;
      return {
        monthCents: d.month_cents ?? 0,
        pendingTeams: d.pending_teams ?? 0,
        actionsWaiting: d.actions_waiting ?? 0,
      };
    },
  });
}

/** Ouvre une app : son chemin sur le site, ou son adresse sur le téléphone. */
export async function openApp(app: RaApp): Promise<void> {
  if (Platform.OS === "web") {
    window.location.assign(app.webPath);
    return;
  }
  const native = `${app.scheme}://`;
  if (await Linking.canOpenURL(native).catch(() => false)) {
    await Linking.openURL(native);
    return;
  }
  await Linking.openURL(`${SITE_URL}${app.webPath}`);
}

/** Active une app pour la personne, puis l'ouvre. */
export function useActivateAndOpen() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (app: RaApp) => {
      const { error } = await supabase.rpc("activate_app", { p_app: app.id });
      if (error) throw error;
      await client.invalidateQueries({ queryKey: ["my-apps"] });
      await openApp(app);
    },
  });
}
