import { type NavItem, useOrg } from "@ra/kit";
import { CalendarOff, LayoutDashboard, UserRound, Users } from "lucide-react-native";
import { useTranslation } from "react-i18next";

export function useNav(): NavItem[] {
  const { t } = useTranslation();
  const { can } = useOrg();
  return [
    { href: "/", label: t("nav.dashboard"), icon: LayoutDashboard, visible: can("manager") },
    { href: "/people", label: t("nav.people"), icon: Users, visible: can("manager") },
    { href: "/leave", label: t("nav.leave"), icon: CalendarOff },
    { href: "/me", label: t("nav.me"), icon: UserRound },
  ];
}
