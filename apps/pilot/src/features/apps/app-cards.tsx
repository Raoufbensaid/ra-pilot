/**
 * Cartes d'apps du portail : raccourcis vers les apps ouvertes et à venir,
 * carte d'une app à activer, liste des apps prévues.
 */
import type { RaApp } from "@ra/apps";
import {
  Button,
  Card,
  type Palette,
  radius,
  shadow,
  slab,
  space,
  Text,
  TONES,
  type Tone,
  textStyles,
  useTheme,
} from "@ra/ui";
import { FileText, PenTool, Users, Wallet } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { language } from "@/i18n";
import { openApp, useActivateAndOpen } from "./api";

/** Famille de couleur de chaque app dans la charte. */
const APP_TONE: Record<string, Tone> = {
  budget: "mint",
  devis: "honey",
  sign: "peri",
  crm: "clay",
  pilot: "slate",
};

const ICONS = { wallet: Wallet, "file-text": FileText, "pen-tool": PenTool, users: Users };

function AppIcon({
  app,
  size = 36,
  onTone = false,
}: {
  app: RaApp;
  size?: number;
  /** Posée sur une surface de sa propre couleur : fond blanc pour rester visible. */
  onTone?: boolean;
}) {
  const tone = TONES[APP_TONE[app.id] ?? "slate"];
  const Icon = ICONS[app.icon as keyof typeof ICONS] ?? Wallet;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size > 30 ? radius.sm : radius.xs,
        backgroundColor: onTone ? "#FFFFFF" : tone.face,
        boxShadow: `0 3px 0 -1px ${tone.edge}`,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {size > 30 ? <Icon size={18} color={tone.ink} strokeWidth={1.75} /> : null}
    </View>
  );
}

function Header({ app }: { app: RaApp }) {
  const s = styles(useTheme());
  return (
    <View style={s.header}>
      <AppIcon app={app} />
      <View style={s.flex}>
        <Text style={s.name}>{app.name}</Text>
        <Text style={s.tagline}>{app.tagline[language]}</Text>
      </View>
    </View>
  );
}

/** Raccourcis vers les apps : celles ouvertes (à leur couleur) puis celles à venir. */
export function AppShortcuts({ active, soon }: { active: RaApp[]; soon: RaApp[] }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  return (
    <View style={s.shortcuts}>
      {active.map((app) => {
        const tone = TONES[APP_TONE[app.id] ?? "slate"];
        return (
          <Pressable
            key={app.id}
            accessibilityRole="button"
            accessibilityLabel={t("home.open", { name: app.name })}
            onPress={() => void openApp(app)}
            style={({ pressed }) => [
              s.shortcut,
              { backgroundColor: tone.face, boxShadow: slab(tone.edge, 3) },
              pressed && { transform: [{ translateY: 2 }] },
            ]}
          >
            <AppIcon app={app} size={34} onTone />
            <Text style={[s.name, { color: tone.ink }]}>{app.name.replace(/^Ra /, "")}</Text>
          </Pressable>
        );
      })}
      {soon.map((app) => (
        <View
          key={app.id}
          style={[s.shortcut, { backgroundColor: c.surface, boxShadow: shadow.blockLow }]}
        >
          <AppIcon app={app} size={34} />
          <Text style={[s.name, { color: c.textSecondary }]}>{app.name.replace(/^Ra /, "")}</Text>
          <Text style={s.soonTag}>{t("dashboard.soonShort")}</Text>
        </View>
      ))}
    </View>
  );
}

/** App disponible pas encore ouverte : l'activer l'ouvre aussitôt. */
export function AvailableAppCard({ app }: { app: RaApp }) {
  const { t } = useTranslation();
  const activate = useActivateAndOpen();
  return (
    <Card>
      <Header app={app} />
      <Button
        variant="secondary"
        label={t("home.activate", { name: app.name })}
        loading={activate.isPending}
        onPress={() => activate.mutate(app)}
      />
    </Card>
  );
}

/** Apps à venir, en liste. */
export function SoonList({ apps }: { apps: RaApp[] }) {
  const { t } = useTranslation();
  const s = styles(useTheme());
  return (
    <Card style={s.list}>
      {apps.map((app, i) => (
        <View key={app.id} style={[s.row, i === 0 && s.first]}>
          <View style={s.soonName}>
            <AppIcon app={app} size={26} />
            <Text style={s.name}>{app.name}</Text>
          </View>
          <Text style={[s.pill, s.planned]}>{t("home.planned")}</Text>
        </View>
      ))}
    </Card>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    header: { flexDirection: "row", alignItems: "center", gap: space.md },
    name: { ...textStyles.label, color: c.text },
    tagline: { ...textStyles.meta, color: c.textMuted, fontVariant: undefined },
    row: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: space.md,
      paddingVertical: space.sm,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
    first: { borderTopWidth: 0 },
    label: { ...textStyles.body, fontSize: 14, color: c.textSecondary },
    value: { ...textStyles.meta, color: c.text },
    pill: {
      ...textStyles.meta,
      fontSize: 12,
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: radius.pill,
      overflow: "hidden",
    },
    planned: { backgroundColor: c.background, color: c.textSecondary },
    list: { paddingVertical: space.xs, gap: 0 },
    soonName: { flexDirection: "row", alignItems: "center", gap: space.sm },
    shortcuts: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
    shortcut: {
      flexGrow: 1,
      flexBasis: 110,
      alignItems: "center",
      gap: 6,
      paddingVertical: space.md,
      borderRadius: radius.md,
    },
    soonTag: { ...textStyles.meta, fontSize: 12, color: c.textFaint },
  });
