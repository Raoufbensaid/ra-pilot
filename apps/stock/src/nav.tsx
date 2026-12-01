import { type NavItem, useOrg } from "@ra/kit";
import {
  ArrowLeftRight,
  ClipboardCheck,
  FileInput,
  LayoutDashboard,
  Package,
} from "lucide-react-native";
import { useTranslation } from "react-i18next";

export function useNav(): NavItem[] {
  const { t } = useTranslation();
  const { can } = useOrg();
  return [
    { href: "/", label: t("nav.dashboard"), icon: LayoutDashboard },
    { href: "/products", label: t("nav.products"), icon: Package },
    { href: "/movements", label: t("nav.movements"), icon: ArrowLeftRight },
    { href: "/inventory", label: t("nav.inventory"), icon: ClipboardCheck },
    { href: "/quotes", label: t("nav.quotes"), icon: FileInput, visible: can("manager") },
  ];
}
