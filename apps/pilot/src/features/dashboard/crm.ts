/**
 * Chiffres de Ra CRM pour le tableau de bord : une seule source, la
 * passerelle crm.pilot_dashboard (données de la personne connectée seulement).
 */
import { useSession } from "@ra/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface CrmAction {
  kind: "crm_task_due";
  taskId: string;
  title: string;
  contactName: string;
  dueOn: string;
}

export interface CrmDashboard {
  actions: CrmAction[];
  actionCount: number;
  overdueCount: number;
  openCents: number;
  openCount: number;
  wonMonthCents: number;
  wonMonthCount: number;
}

interface Raw {
  action_count: number;
  actions: {
    kind: "crm_task_due";
    task_id: string;
    title: string;
    contact_name: string;
    due_on: string;
  }[];
  overdue_count: number;
  open_cents: number;
  open_count: number;
  won_month_cents: number;
  won_month_count: number;
}

export function toCrmDashboard(raw: Raw): CrmDashboard {
  return {
    actions: raw.actions.map((a) => ({
      kind: a.kind,
      taskId: a.task_id,
      title: a.title,
      contactName: a.contact_name,
      dueOn: a.due_on,
    })),
    actionCount: raw.action_count,
    overdueCount: raw.overdue_count,
    openCents: Number(raw.open_cents),
    openCount: raw.open_count,
    wonMonthCents: Number(raw.won_month_cents),
    wonMonthCount: raw.won_month_count,
  };
}

/** Données de Ra CRM, seulement si l'app est activée. */
export function useCrmDashboard(enabled: boolean) {
  const userId = useSession().session?.user.id ?? null;
  return useQuery({
    queryKey: ["crm-dashboard", userId],
    enabled: enabled && userId !== null,
    queryFn: async (): Promise<CrmDashboard> => {
      const { data, error } = await supabase.schema("crm").rpc("pilot_dashboard");
      if (error) throw error;
      return toCrmDashboard(data as Raw);
    },
  });
}
