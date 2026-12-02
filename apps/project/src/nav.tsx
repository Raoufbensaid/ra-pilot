import { type NavItem, useOrg } from "@ra/kit";
import { BarChart3, FolderKanban, ListTodo } from "lucide-react-native";
import { useTranslation } from "react-i18next";

export function useNav(): NavItem[] {
  const { t } = useTranslation();
  const { can } = useOrg();
  return [
    { href: "/", label: t("nav.projects"), icon: FolderKanban },
    { href: "/mine", label: t("nav.mine"), icon: ListTodo },
    { href: "/reports", label: t("nav.reports"), icon: BarChart3, visible: can("manager") },
  ];
}
