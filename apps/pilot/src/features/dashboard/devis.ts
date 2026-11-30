/**
 * Chiffres de Ra Devis pour le tableau de bord : une seule source, la
 * passerelle devis.pilot_dashboard (devis de la personne connectée seulement).
 */
import { useSession } from "@ra/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface DevisAction {
  kind: "quote_to_follow_up";
  quoteId: string;
  number: string;
  clientName: string;
  amountCents: number;
  validUntil: string;
}

export interface DevisDashboard {
  actions: DevisAction[];
  actionCount: number;
  pendingCents: number;
  pendingCount: number;
  acceptedMonthCents: number;
  acceptedMonthCount: number;
  /** Part des devis acceptés parmi ceux qui ont eu une réponse en 90 jours ; null sans réponse. */
  acceptanceRate: number | null;
}

interface Raw {
  action_count: number;
  actions: {
    kind: "quote_to_follow_up";
    quote_id: string;
    number: string;
    client_name: string;
    amount_cents: number;
    valid_until: string;
  }[];
  pending_cents: number;
  pending_count: number;
  accepted_month_cents: number;
  accepted_month_count: number;
  answered_90: number;
  accepted_90: number;
}

export function toDevisDashboard(raw: Raw): DevisDashboard {
  return {
    actions: raw.actions.map((a) => ({
      kind: a.kind,
      quoteId: a.quote_id,
      number: a.number,
      clientName: a.client_name,
      amountCents: Number(a.amount_cents),
      validUntil: a.valid_until,
    })),
    actionCount: raw.action_count,
    pendingCents: Number(raw.pending_cents),
    pendingCount: raw.pending_count,
    acceptedMonthCents: Number(raw.accepted_month_cents),
    acceptedMonthCount: raw.accepted_month_count,
    acceptanceRate: raw.answered_90 > 0 ? raw.accepted_90 / raw.answered_90 : null,
  };
}

/** Données de Ra Devis, seulement si l'app est activée. */
export function useDevisDashboard(enabled: boolean) {
  const userId = useSession().session?.user.id ?? null;
  return useQuery({
    queryKey: ["devis-dashboard", userId],
    enabled: enabled && userId !== null,
    queryFn: async (): Promise<DevisDashboard> => {
      const { data, error } = await supabase.schema("devis").rpc("pilot_dashboard");
      if (error) throw error;
      return toDevisDashboard(data as Raw);
    },
  });
}
