/**
 * Tout ce que le portail affiche : les apps de la personne et les chiffres de
 * chacune. Partagé par l'accueil et les pages d'app. Une app en panne
 * n'empêche pas les autres de s'afficher.
 */
import { type AppGroups, groupApps, RA_APPS } from "@ra/apps";
import { useMyApps } from "@/features/apps/api";
import { useDashboard } from "./api";
import { useCrmDashboard } from "./crm";
import { useDevisDashboard } from "./devis";
import { useSignDashboard } from "./sign";

const NO_GROUPS: AppGroups = { active: [], available: [], soon: [] };

export function usePortal() {
  const mine = useMyApps();
  const groups = mine.isSuccess ? groupApps(RA_APPS, mine.data) : NO_GROUPS;
  const has = (id: string) => groups.active.some((app) => app.id === id);
  const budget = useDashboard(has("budget"));
  const devis = useDevisDashboard(has("devis"));
  const crm = useCrmDashboard(has("crm"));
  const sign = useSignDashboard(has("sign"));
  // Une app est « prête » quand elle a répondu, en bien ou en mal.
  const settled = (id: string, q: { data?: unknown; isError: boolean }) =>
    !has(id) || q.data !== undefined || q.isError;
  return {
    mine,
    groups,
    has,
    budget,
    devis,
    crm,
    sign,
    loading:
      mine.isPending || budget.isLoading || devis.isLoading || crm.isLoading || sign.isLoading,
    dataError: budget.isError || devis.isError || crm.isError || sign.isError,
    todoReady:
      groups.active.length > 0 &&
      settled("budget", budget) &&
      settled("devis", devis) &&
      settled("crm", crm) &&
      settled("sign", sign),
  };
}
