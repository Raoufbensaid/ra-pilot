/**
 * Menu du portail : barre fixe à gauche sur grand écran, barre du haut avec un
 * tiroir sur téléphone. Accueil, une entrée par app ouverte, Réglages.
 */
import { groupApps, RA_APPS } from "@ra/apps";
import { BrandMark, type Palette, radius, shadow, space, Text, textStyles, useTheme } from "@ra/ui";
import { router, usePathname } from "expo-router";
import { BarChart3, Home, Menu, Settings, X } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useMyApps } from "@/features/apps/api";
import { appColors } from "@/features/apps/app-cards";
import { useDisplayName } from "@/features/apps/display-name";

/** Largeur à partir de laquelle le menu reste ouvert à gauche. */
export const WIDE = 900;

export function useWide(): boolean {
  return useWindowDimensions().width >= WIDE;
}

interface Entry {
  href: string;
  label: string;
  /** Couleur de l'app (pastille) ; sinon une icône. */
  tone?: { face: string; edge: string };
  icon?: "home" | "settings" | "analytics";
}

function useEntries(): { main: Entry[]; apps: Entry[]; settings: Entry } {
  const { t } = useTranslation();
  const mine = useMyApps();
  const active = mine.isSuccess ? groupApps(RA_APPS, mine.data).active : [];
  return {
    main: [
      { href: "/", label: t("nav.home"), icon: "home" },
      { href: "/analytics", label: t("analytics.nav"), icon: "analytics" },
    ],
    apps: active.map((app) => ({
      href: `/apps/${app.id}`,
      label: app.name,
      tone: appColors(app),
    })),
    settings: { href: "/settings", label: t("nav.settings"), icon: "settings" },
  };
}

function NavItem({ entry, onDone }: { entry: Entry; onDone?: () => void }) {
  const c = useTheme();
  const s = styles(c);
  const path = usePathname();
  const on = entry.href === "/" ? path === "/" : path.startsWith(entry.href);
  const color = on ? c.onPrimary : c.textSecondary;
  const Icon = entry.icon === "settings" ? Settings : entry.icon === "analytics" ? BarChart3 : Home;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ selected: on }}
      onPress={() => {
        onDone?.();
        if (!on) router.navigate(entry.href as never);
      }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        s.item,
        on ? { backgroundColor: c.primary, boxShadow: shadow.blockPrimary } : null,
        !on && (hovered || pressed) ? { backgroundColor: c.background } : null,
      ]}
    >
      {entry.tone ? (
        <View
          style={[
            s.dot,
            { backgroundColor: entry.tone.face, boxShadow: `0 2px 0 -0.5px ${entry.tone.edge}` },
          ]}
        />
      ) : (
        <Icon size={18} color={color} strokeWidth={1.75} />
      )}
      <Text style={[s.itemText, { color: on ? c.onPrimary : c.text }]}>{entry.label}</Text>
    </Pressable>
  );
}

/** Contenu du menu, le même à gauche et dans le tiroir. */
function NavList({ onDone }: { onDone?: () => void }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const { main, apps, settings } = useEntries();
  const name = useDisplayName().data;
  return (
    <View style={s.list}>
      <View style={s.brand}>
        <BrandMark name="Ra Pilot" />
      </View>
      {main.map((e) => (
        <NavItem key={e.href} entry={e} onDone={onDone} />
      ))}
      {apps.length > 0 ? <Text style={s.group}>{t("nav.myApps")}</Text> : null}
      {apps.map((e) => (
        <NavItem key={e.href} entry={e} onDone={onDone} />
      ))}
      <View style={s.spacer} />
      <NavItem entry={settings} onDone={onDone} />
      {name ? (
        <View style={s.account}>
          <View style={s.avatar}>
            <Text style={s.avatarText}>{name.charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={s.accountName} numberOfLines={1}>
            {name}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Menu fixe à gauche (grand écran). */
export function Sidebar() {
  const s = styles(useTheme());
  return (
    <ScrollView style={s.sidebar} contentContainerStyle={s.sidebarInner}>
      <NavList />
    </ScrollView>
  );
}

/** Barre du haut avec le bouton menu, et le tiroir qu'il ouvre (téléphone). */
export function MenuBar() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const [open, setOpen] = useState(false);
  return (
    <View style={s.bar}>
      <BrandMark name="Ra Pilot" />
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t("nav.menu")}
        hitSlop={12}
        style={s.menuButton}
      >
        <Menu size={22} color={c.text} strokeWidth={1.75} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={s.overlay}>
          <View style={s.drawer}>
            <Pressable
              onPress={() => setOpen(false)}
              accessibilityRole="button"
              accessibilityLabel={t("nav.close")}
              hitSlop={12}
              style={s.close}
            >
              <X size={22} color={c.text} strokeWidth={1.75} />
            </Pressable>
            <NavList onDone={() => setOpen(false)} />
          </View>
          <Pressable
            style={s.scrim}
            onPress={() => setOpen(false)}
            accessibilityLabel={t("nav.close")}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    sidebar: {
      width: 240,
      flexGrow: 0,
      backgroundColor: c.surface,
      borderRightWidth: 1,
      borderRightColor: c.border,
    },
    sidebarInner: { flexGrow: 1, padding: space.md },
    list: { flexGrow: 1, gap: 4 },
    brand: { paddingHorizontal: space.xs, paddingTop: space.xs, paddingBottom: space.lg },
    group: {
      ...textStyles.kicker,
      color: c.textFaint,
      paddingHorizontal: space.sm,
      paddingTop: space.lg,
      paddingBottom: space.xs,
    },
    item: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingHorizontal: space.sm,
      paddingVertical: 9,
      borderRadius: radius.sm,
    },
    itemText: { ...textStyles.label },
    dot: { width: 16, height: 16, borderRadius: 5, marginHorizontal: 1 },
    spacer: { flexGrow: 1, minHeight: space.xl },
    account: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingHorizontal: space.sm,
      paddingTop: space.md,
      marginTop: space.xs,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
    avatar: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: c.background,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: { ...textStyles.meta, color: c.text },
    accountName: { ...textStyles.body, color: c.text, flexShrink: 1 },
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
    menuButton: { padding: space.xs },
    overlay: { flex: 1, flexDirection: "row" },
    drawer: {
      width: 280,
      maxWidth: "85%",
      backgroundColor: c.surface,
      padding: space.md,
      boxShadow: "0 0 40px rgba(22, 25, 34, 0.25)",
    },
    close: { alignSelf: "flex-end", padding: space.xs },
    scrim: { flex: 1, backgroundColor: "rgba(22, 25, 34, 0.35)" },
  });
