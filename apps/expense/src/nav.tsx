import { type NavItem, useOrg } from "@ra/kit";
import { BarChart3, CheckCheck, Receipt, Settings } from "lucide-react-native";
import { useTranslation } from "react-i18next";

export function useNav(): NavItem[] {
  const { t } = useTranslation();
  const { can } = useOrg();
  return [
    { href: "/", label: t("nav.reports"), icon: Receipt },
    { href: "/approvals", label: t("nav.approvals"), icon: CheckCheck, visible: can("manager") },
    { href: "/dashboard", label: t("nav.dashboard"), icon: BarChart3, visible: can("manager") },
    { href: "/settings", label: t("nav.settings"), icon: Settings, visible: can("admin") },
  ];
}
