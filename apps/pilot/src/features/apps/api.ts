/**
 * Données du portail : les apps ouvertes par la personne (pilot.my_apps).
 * Les chiffres de Ra Budget passent par features/dashboard.
 */
import type { RaApp } from "@ra/apps";
import { useSession } from "@ra/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { Platform } from "react-native";
import { supabase } from "@/lib/supabase";

/** Adresse du site quand l'app n'est pas installée sur le téléphone. */
const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? "https://ra-pilot.pages.dev";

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

/**
 * Active une app après vérification d'identité. Vrai si c'est fait ; faux si
 * la base demande encore une authentification récente.
 */
export function useActivateVerified() {
  const client = useQueryClient();
  return async (app: RaApp): Promise<boolean> => {
    const { error } = await supabase.rpc("activate_app", { p_app: app.id });
    if (error) return false;
    await client.invalidateQueries({ queryKey: ["my-apps"] });
    return true;
  };
}
