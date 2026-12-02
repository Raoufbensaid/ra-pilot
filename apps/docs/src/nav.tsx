import { type NavItem, useOrg } from "@ra/kit";
import { BarChart3, FileSignature, FolderOpen } from "lucide-react-native";
import { useTranslation } from "react-i18next";

export function useNav(): NavItem[] {
  const { t } = useTranslation();
  const { can } = useOrg();
  return [
    { href: "/", label: t("nav.browse"), icon: FolderOpen },
    { href: "/sign", label: t("nav.sign"), icon: FileSignature },
    { href: "/stats", label: t("nav.stats"), icon: BarChart3, visible: can("manager") },
  ];
}
