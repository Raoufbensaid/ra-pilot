/**
 * Coquille commune des apps d'entreprise : menu à gauche sur grand écran
 * (tiroir sur téléphone), organisation courante, retour à Ra Pilot et
 * déconnexion. La charte (clair, touches, couleur de l'app) vient de @ra/ui.
 */
import { findApp } from "@ra/apps";
import { useSupabase } from "@ra/auth";
import { BrandMark, type Palette, radius, shadow, space, Text, textStyles, useTheme } from "@ra/ui";
import { router, usePathname } from "expo-router";
import { ArrowLeft, Building2, Check, LogOut, Menu, X } from "lucide-react-native";
import { type ComponentType, type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useOrg } from "./org";

export const WIDE = 900;

export function useWide(): boolean {
  return useWindowDimensions().width >= WIDE;
}

export interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  /** Masqué si la personne n'a pas ce droit. */
  visible?: boolean;
}

function backToPilot() {
  if (Platform.OS === "web") window.location.assign("/");
}

function NavLink({ item, onDone }: { item: NavItem; onDone?: () => void }) {
  const c = useTheme();
  const s = styles(c);
  const path = usePathname();
  const on =
    item.href === "/" ? path === "/" : path === item.href || path.startsWith(`${item.href}/`);
  const Icon = item.icon;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ selected: on }}
      onPress={() => {
        onDone?.();
        if (!on) router.navigate(item.href as never);
      }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        s.item,
        on ? { backgroundColor: c.primary, boxShadow: shadow.blockPrimary } : null,
        !on && (hovered || pressed) ? { backgroundColor: c.background } : null,
      ]}
    >
      <Icon size={18} color={on ? c.onPrimary : c.textSecondary} strokeWidth={1.75} />
      <Text style={[s.itemText, { color: on ? c.onPrimary : c.text }]}>{item.label}</Text>
    </Pressable>
  );
}

/** Choix de l'organisation courante. */
export function OrgSwitcher() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const { orgs, org, setOrgId } = useOrg();
  const [open, setOpen] = useState(false);
  if (!org) return null;
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t("kit.switchOrg")}
        style={s.org}
      >
        <Building2 size={16} color={c.textSecondary} strokeWidth={1.75} />
        <View style={s.flex}>
          <Text style={s.orgLabel}>{t("kit.organization")}</Text>
          <Text style={s.orgName} numberOfLines={1}>
            {org.name}
          </Text>
        </View>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.scrim} onPress={() => setOpen(false)}>
          <View style={s.sheet}>
            <Text style={s.sheetTitle}>{t("kit.switchOrg")}</Text>
            {orgs.map((o) => (
              <Pressable
                key={o.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: o.id === org.id }}
                onPress={() => {
                  setOrgId(o.id);
                  setOpen(false);
                }}
                style={s.sheetRow}
              >
                <Text style={[s.flex, s.itemText, { color: c.text }]} numberOfLines={1}>
                  {o.name}
                </Text>
                {o.id === org.id ? <Check size={18} color={c.accent} strokeWidth={2} /> : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

function NavList({
  appId,
  items,
  onDone,
}: {
  appId: string;
  items: NavItem[];
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const supabase = useSupabase();
  const app = findApp(appId);
  return (
    <View style={s.list}>
      <View style={s.brand}>
        <BrandMark name={app?.name ?? appId} />
      </View>
      <OrgSwitcher />
      <View style={s.gap} />
      {items
        .filter((i) => i.visible !== false)
        .map((i) => (
          <NavLink key={i.href} item={i} onDone={onDone} />
        ))}
      <View style={s.spacer} />
      {Platform.OS === "web" ? (
        <Pressable accessibilityRole="link" onPress={backToPilot} style={s.item}>
          <ArrowLeft size={18} color={c.textSecondary} strokeWidth={1.75} />
          <Text style={[s.itemText, { color: c.text }]}>{t("kit.backToPilot")}</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => void supabase.auth.signOut()}
        style={s.item}
      >
        <LogOut size={18} color={c.textSecondary} strokeWidth={1.75} />
        <Text style={[s.itemText, { color: c.text }]}>{t("kit.signOut")}</Text>
      </Pressable>
    </View>
  );
}

/** Coquille d'une app : menu + page. */
export function AppShell({
  appId,
  items,
  children,
}: {
  appId: string;
  items: NavItem[];
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const wide = useWide();
  const [open, setOpen] = useState(false);
  const app = findApp(appId);
  return (
    <SafeAreaView style={[s.safe, { flexDirection: wide ? "row" : "column" }]}>
      {wide ? (
        <ScrollView style={s.sidebar} contentContainerStyle={s.sidebarInner}>
          <NavList appId={appId} items={items} />
        </ScrollView>
      ) : (
        <View style={s.bar}>
          <BrandMark name={app?.name ?? appId} />
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t("kit.menu")}
            hitSlop={12}
          >
            <Menu size={22} color={c.text} strokeWidth={1.75} />
          </Pressable>
          <Modal
            visible={open}
            transparent
            animationType="fade"
            onRequestClose={() => setOpen(false)}
          >
            <View style={s.overlay}>
              <View style={s.drawer}>
                <Pressable
                  onPress={() => setOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel={t("kit.closeMenu")}
                  hitSlop={12}
                  style={s.close}
                >
                  <X size={22} color={c.text} strokeWidth={1.75} />
                </Pressable>
                <NavList appId={appId} items={items} onDone={() => setOpen(false)} />
              </View>
              <Pressable
                style={s.flex}
                onPress={() => setOpen(false)}
                accessibilityLabel={t("kit.closeMenu")}
              />
            </View>
          </Modal>
        </View>
      )}
      <View style={s.flex}>{children}</View>
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    safe: { flex: 1, backgroundColor: c.background },
    sidebar: {
      width: 240,
      flexGrow: 0,
      backgroundColor: c.surface,
      borderRightWidth: 1,
      borderRightColor: c.border,
    },
    sidebarInner: { flexGrow: 1, padding: space.md },
    list: { flexGrow: 1, gap: 4 },
    brand: { paddingHorizontal: space.xs, paddingTop: space.xs, paddingBottom: space.md },
    gap: { height: space.md },
    item: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingHorizontal: space.sm,
      paddingVertical: 9,
      borderRadius: radius.sm,
    },
    itemText: { ...textStyles.label },
    spacer: { flexGrow: 1, minHeight: space.xl },
    org: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      padding: space.sm,
      borderRadius: radius.sm,
      backgroundColor: c.background,
    },
    orgLabel: { ...textStyles.meta, fontSize: 11, color: c.textFaint },
    orgName: { ...textStyles.label, color: c.text },
    bar: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      backgroundColor: c.surface,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
    },
    overlay: { flex: 1, flexDirection: "row", backgroundColor: "rgba(22, 25, 34, 0.35)" },
    drawer: { width: 280, maxWidth: "85%", backgroundColor: c.surface, padding: space.md },
    close: { alignSelf: "flex-end", padding: space.xs },
    scrim: {
      flex: 1,
      backgroundColor: "rgba(22, 25, 34, 0.35)",
      justifyContent: "center",
      padding: space.lg,
    },
    sheet: {
      width: "100%",
      maxWidth: 420,
      alignSelf: "center",
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      padding: space.lg,
      gap: space.xs,
      boxShadow: shadow.block,
    },
    sheetTitle: { ...textStyles.title, color: c.text, marginBottom: space.sm },
    sheetRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingVertical: space.md,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
  });
