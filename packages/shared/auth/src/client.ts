/**
 * Client Supabase d'une app. L'URL et la clé « publishable » sont publiques par
 * nature : la sécurité repose sur les règles RLS de la base.
 */
import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";

export function createSupabaseClient({
  url,
  key,
  schema = "public",
}: {
  url: string | undefined;
  key: string | undefined;
  /** Espace de la base utilisé par défaut par l'app (« budget », « crm »…). */
  schema?: string;
}) {
  const client = createClient(url ?? "http://localhost:54321", key ?? "non-configure", {
    // Le type de Supabase attend un nom d'espace connu à l'avance ; on garde le
    // type par défaut, l'espace réel est choisi à l'exécution.
    db: { schema: schema as "public" },
    auth: {
      // Sur le web, le navigateur garde la session (localStorage), partagée par
      // toutes les apps du site ; sur mobile, AsyncStorage.
      storage: Platform.OS === "web" ? undefined : AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  // Sur mobile, on ne rafraîchit la session que lorsque l'app est au premier plan.
  if (Platform.OS !== "web") {
    AppState.addEventListener("change", (state) => {
      if (state === "active") client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
  }
  return client;
}

export type RaSupabaseClient = ReturnType<typeof createSupabaseClient>;
