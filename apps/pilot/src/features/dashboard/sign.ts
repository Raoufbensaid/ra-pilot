/**
 * Chiffres de Ra Sign pour le tableau de bord : une seule source, la
 * passerelle sign.pilot_dashboard (demandes de la personne connectée seulement).
 */
import { useSession } from "@ra/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface SignAction {
  kind: "signature_to_follow_up";
  requestId: string;
  title: string;
  signerName: string;
  expiresOn: string;
}

export interface SignDashboard {
  actions: SignAction[];
  actionCount: number;
  waitingCount: number;
  signedMonthCount: number;
}

interface Raw {
  action_count: number;
  actions: {
    kind: "signature_to_follow_up";
    request_id: string;
    title: string;
    signer_name: string;
    expires_on: string;
  }[];
  waiting_count: number;
  signed_month_count: number;
}

export function toSignDashboard(raw: Raw): SignDashboard {
  return {
    actions: raw.actions.map((a) => ({
      kind: a.kind,
      requestId: a.request_id,
      title: a.title,
      signerName: a.signer_name,
      expiresOn: a.expires_on,
    })),
    actionCount: raw.action_count,
    waitingCount: raw.waiting_count,
    signedMonthCount: raw.signed_month_count,
  };
}

/** Données de Ra Sign, seulement si l'app est activée. */
export function useSignDashboard(enabled: boolean) {
  const userId = useSession().session?.user.id ?? null;
  return useQuery({
    queryKey: ["sign-dashboard", userId],
    enabled: enabled && userId !== null,
    queryFn: async (): Promise<SignDashboard> => {
      const { data, error } = await supabase.schema("sign").rpc("pilot_dashboard");
      if (error) throw error;
      return toSignDashboard(data as Raw);
    },
  });
}
