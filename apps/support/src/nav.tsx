import { type NavItem, useOrg } from "@ra/kit";
import { BarChart3, BookOpen, Inbox, Settings } from "lucide-react-native";
import { useTranslation } from "react-i18next";

export function useNav(): NavItem[] {
  const { t } = useTranslation();
  const { can } = useOrg();
  return [
    { href: "/", label: t("nav.inbox"), icon: Inbox },
    { href: "/kb", label: t("nav.kb"), icon: BookOpen },
    { href: "/stats", label: t("nav.stats"), icon: BarChart3 },
    { href: "/settings", label: t("nav.settings"), icon: Settings, visible: can("manager") },
  ];
}
