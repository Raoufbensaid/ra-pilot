import { type NavItem, useOrg } from "@ra/kit";
import {
  Building2,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Settings,
  Truck,
} from "lucide-react-native";
import { useTranslation } from "react-i18next";

export function useNav(): NavItem[] {
  const { t } = useTranslation();
  const { can } = useOrg();
  return [
    { href: "/", label: t("nav.dashboard"), icon: LayoutDashboard, visible: can("manager") },
    { href: "/requests", label: t("nav.requests"), icon: ClipboardList },
    { href: "/orders", label: t("nav.orders"), icon: Truck, visible: can("manager") },
    { href: "/invoices", label: t("nav.invoices"), icon: FileText, visible: can("manager") },
    { href: "/suppliers", label: t("nav.suppliers"), icon: Building2 },
    { href: "/settings", label: t("nav.settings"), icon: Settings, visible: can("admin") },
  ];
}
