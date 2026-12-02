import { type NavItem, useOrg } from "@ra/kit";
import { BarChart3, CheckCheck, Clock, Settings, Sheet, Users } from "lucide-react-native";
import { useTranslation } from "react-i18next";

/** Menu de Ra Time : les écrans de gestion selon le rôle. */
export function useNav(): NavItem[] {
  const { t } = useTranslation();
  const { can } = useOrg();
  return [
    { href: "/", label: t("nav.clock"), icon: Clock },
    { href: "/sheet", label: t("nav.sheet"), icon: Sheet },
    { href: "/approvals", label: t("nav.approvals"), icon: CheckCheck, visible: can("manager") },
    { href: "/team", label: t("nav.team"), icon: Users, visible: can("manager") },
    { href: "/reports", label: t("nav.reports"), icon: BarChart3, visible: can("manager") },
    { href: "/settings", label: t("nav.settings"), icon: Settings, visible: can("admin") },
  ];
}
