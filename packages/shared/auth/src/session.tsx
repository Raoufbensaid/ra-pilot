import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import type { RaSupabaseClient } from "./client";

interface SessionState {
  session: Session | null;
  /** Vrai tant qu'on ne sait pas encore si une session est enregistrée. */
  loading: boolean;
}

const SessionContext = createContext<SessionState>({ session: null, loading: true });
const ClientContext = createContext<RaSupabaseClient | null>(null);

/** Suit la session du compte Ra Pilot (la même pour toutes les apps). */
export function SessionProvider({
  client,
  children,
}: {
  client: RaSupabaseClient;
  children: ReactNode;
}) {
  const [state, setState] = useState<SessionState>({ session: null, loading: true });
  const queryClient = useQueryClient();
  const lastUserId = useRef<string | null>(null);

  useEffect(() => {
    client.auth
      .getSession()
      .then(({ data }) => {
        lastUserId.current = data.session?.user.id ?? null;
        setState({ session: data.session, loading: false });
      })
      .catch(() => setState({ session: null, loading: false }));
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      // Déconnexion ou changement de compte : on oublie les données en cache du
      // compte précédent, pour qu'un autre compte sur cet appareil ne les voie jamais.
      const userId = session?.user.id ?? null;
      if (userId !== lastUserId.current) queryClient.clear();
      lastUserId.current = userId;
      setState({ session, loading: false });
    });
    return () => data.subscription.unsubscribe();
  }, [client, queryClient]);

  return (
    <ClientContext.Provider value={client}>
      <SessionContext.Provider value={state}>{children}</SessionContext.Provider>
    </ClientContext.Provider>
  );
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}

/** Client Supabase de l'app, donné à SessionProvider. */
export function useSupabase(): RaSupabaseClient {
  const client = useContext(ClientContext);
  if (!client) throw new Error("useSupabase : SessionProvider manquant autour de l'app");
  return client;
}
