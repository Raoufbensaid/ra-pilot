/**
 * Activation d'une app pour le compte connecté (pilot.user_apps). La base
 * demande une authentification récente (moins de 10 minutes) pour activer une
 * nouvelle app ; une app déjà activée ou le portail passent toujours.
 */
import { useCallback, useEffect, useState } from "react";
import { useSession, useSupabase } from "./session";

/** Le strict nécessaire du client Supabase, pour pouvoir le tester. */
type PilotRpcClient = {
  schema(name: string): {
    rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ error: unknown }>;
  };
};

/** « ok » : activée (ou déjà) ; « reauth » : authentification récente demandée. */
export type ActivationResult = "ok" | "reauth" | "error";

export async function activateApp(
  client: PilotRpcClient,
  appId: string,
): Promise<ActivationResult> {
  try {
    const { error } = await client.schema("pilot").rpc("activate_app", { p_app: appId });
    if (!error) return "ok";
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: unknown }).message ?? "")
        : "";
    return message.includes("reauth_required") ? "reauth" : "error";
  } catch {
    return "error";
  }
}

/** Heure (en secondes) de la dernière authentification inscrite dans le jeton. */
export function lastAuthAt(accessToken: string | undefined): number | null {
  const part = accessToken?.split(".")[1];
  if (!part) return null;
  try {
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    const amr = (JSON.parse(json) as { amr?: unknown }).amr;
    if (!Array.isArray(amr)) return null;
    const times = amr
      .map((e) => (e as { timestamp?: unknown }).timestamp)
      .filter((x): x is number => typeof x === "number");
    return times.length > 0 ? Math.max(...times) : null;
  } catch {
    return null;
  }
}

/** Inscrit le portail parmi les apps du compte (sans effet si c'est déjà fait). */
export function useActivateApp(appId: string) {
  const client = useSupabase();
  const userId = useSession().session?.user.id ?? null;
  useEffect(() => {
    if (userId) void activateApp(client as unknown as PilotRpcClient, appId);
  }, [client, userId, appId]);
}

export type ActivationState = "checking" | "active" | "needed" | "error";

/**
 * État d'activation d'une app à son ouverture : active (ou déjà), à activer
 * après vérification (« needed »), ou injoignable (« error »).
 */
export function useAppActivation(appId: string, enabled: boolean) {
  const client = useSupabase() as unknown as PilotRpcClient;
  const userId = useSession().session?.user.id ?? null;
  const [state, setState] = useState<ActivationState>("checking");

  const activate = useCallback(async (): Promise<ActivationResult> => {
    const result = await activateApp(client, appId);
    setState(result === "ok" ? "active" : result === "reauth" ? "needed" : "error");
    return result;
  }, [client, appId]);

  useEffect(() => {
    if (!enabled || !userId) return;
    setState("checking");
    void activate();
  }, [enabled, userId, activate]);

  return { state, activate };
}
