/**
 * Activation d'une app pour le compte connecté (pilot.user_apps), à l'ouverture
 * de l'app. Sans effet si elle est déjà activée ; un échec n'empêche jamais
 * d'utiliser l'app.
 */
import { useEffect } from "react";
import { useSession, useSupabase } from "./session";

/** Le strict nécessaire du client Supabase, pour pouvoir le tester. */
type PilotRpcClient = {
  schema(name: string): {
    rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ error: unknown }>;
  };
};

/** Vrai si l'activation est enregistrée (ou l'était déjà). */
export async function activateApp(client: PilotRpcClient, appId: string): Promise<boolean> {
  const { error } = await client.schema("pilot").rpc("activate_app", { p_app: appId });
  return !error;
}

/** Active l'app une fois par compte connecté. */
export function useActivateApp(appId: string) {
  const client = useSupabase();
  const userId = useSession().session?.user.id ?? null;
  useEffect(() => {
    if (userId) void activateApp(client as unknown as PilotRpcClient, appId);
  }, [client, userId, appId]);
}
