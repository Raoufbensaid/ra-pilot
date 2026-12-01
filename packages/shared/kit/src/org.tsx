/**
 * Organisation courante des apps d'entreprise. Chaque compte a au moins son
 * organisation personnelle (créée au premier passage) ; le choix est gardé sur
 * l'appareil et partagé entre les apps du site.
 */

import { useSession, useSupabase } from "@ra/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { type OrgRole, roleAtLeast } from "./format";

export interface Org {
  id: string;
  name: string;
  role: OrgRole;
  personal: boolean;
  member_count: number;
}

export interface Member {
  user_id: string;
  label: string;
  email: string;
  role: OrgRole;
  job_title: string;
  team_ids: string[];
  joined_at: string;
}

export interface Team {
  id: string;
  name: string;
  member_ids: string[];
}

/** Client Supabase vu par le kit : appels de fonctions, espace par espace. */
export type KitClient = {
  schema(name: string): {
    rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
  };
};

const STORAGE_KEY = "ra.currentOrg";

interface OrgContextValue {
  orgs: Org[];
  org: Org | null;
  loading: boolean;
  error: unknown;
  setOrgId: (id: string) => void;
  /** Vrai si la personne a au moins ce rôle dans l'organisation courante. */
  can: (min: OrgRole) => boolean;
  refresh: () => void;
}

const OrgContext = createContext<OrgContextValue | null>(null);

export function useKitClient(): KitClient {
  return useSupabase() as unknown as KitClient;
}

/** Appelle une fonction de la base et lève son erreur, pour React Query. */
export async function callRpc<T>(
  client: KitClient,
  schema: string,
  fn: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await client.schema(schema).rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export function OrgProvider({ children }: { children: ReactNode }) {
  const client = useKitClient();
  const userId = useSession().session?.user.id ?? null;
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => setChosen(v))
      .catch(() => undefined);
  }, []);

  const query = useQuery({
    queryKey: ["kit", "orgs", userId],
    enabled: userId !== null,
    queryFn: async () => {
      let orgs = await callRpc<Org[]>(client, "pilot", "my_orgs");
      if (orgs.length === 0) {
        await callRpc<string>(client, "pilot", "ensure_personal_org");
        orgs = await callRpc<Org[]>(client, "pilot", "my_orgs");
      }
      return orgs;
    },
  });

  const orgs = query.data ?? [];
  const org = orgs.find((o) => o.id === chosen) ?? orgs[0] ?? null;

  const setOrgId = useCallback(
    (id: string) => {
      setChosen(id);
      AsyncStorage.setItem(STORAGE_KEY, id).catch(() => undefined);
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "kit" });
    },
    [queryClient],
  );

  const value: OrgContextValue = {
    orgs,
    org,
    loading: query.isPending && userId !== null,
    error: query.error,
    setOrgId,
    can: (min) => roleAtLeast(org?.role, min),
    refresh: () => void query.refetch(),
  };
  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg(): OrgContextValue {
  const v = useContext(OrgContext);
  if (!v) throw new Error("useOrg doit être utilisé dans <OrgProvider>");
  return v;
}

/** Identifiant de l'organisation courante (lève si elle n'est pas prête). */
export function useOrgId(): string | null {
  return useOrg().org?.id ?? null;
}

export function useMembers() {
  const client = useKitClient();
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["kit-members", orgId],
    enabled: orgId !== null,
    queryFn: () => callRpc<Member[]>(client, "pilot", "org_members", { p_org: orgId }),
  });
}

export function useTeams() {
  const client = useKitClient();
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["kit-teams", orgId],
    enabled: orgId !== null,
    queryFn: () => callRpc<Team[]>(client, "pilot", "org_teams", { p_org: orgId }),
  });
}

/** Libellé d'un membre à partir de son identifiant (ou « ? »). */
export function useMemberLabel(): (userId: string | null | undefined) => string {
  const members = useMembers().data ?? [];
  return (id) => members.find((m) => m.user_id === id)?.label ?? "?";
}
