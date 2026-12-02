import { type NavItem, useOrg } from "@ra/kit";
import { CheckSquare, History, Workflow } from "lucide-react-native";
import { useTranslation } from "react-i18next";

export function useNav(): NavItem[] {
  const { t } = useTranslation();
  const { can } = useOrg();
  return [
    { href: "/", label: t("nav.workflows"), icon: Workflow },
    { href: "/approvals", label: t("nav.approvals"), icon: CheckSquare },
    { href: "/runs", label: t("nav.runs"), icon: History, visible: can("manager") },
  ];
}
