import { type NavItem, useOrg } from "@ra/kit";
import { ArrowLeftRight, CalendarCheck, CalendarRange, Scale } from "lucide-react-native";
import { useTranslation } from "react-i18next";

export function useNav(): NavItem[] {
  const { t } = useTranslation();
  const { can } = useOrg();
  return [
    { href: "/", label: t("nav.board"), icon: CalendarRange },
    { href: "/mine", label: t("nav.mine"), icon: CalendarCheck },
    { href: "/swaps", label: t("nav.swaps"), icon: ArrowLeftRight },
    { href: "/compare", label: t("nav.compare"), icon: Scale, visible: can("manager") },
  ];
}
