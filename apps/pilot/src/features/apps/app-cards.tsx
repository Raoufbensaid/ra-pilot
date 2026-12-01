/**
 * Cartes d'apps du portail : icône d'une app, carte d'une app à activer,
 * liste des apps prévues.
 */
import type { RaApp } from "@ra/apps";
import {
  Button,
  Card,
  type Palette,
  radius,
  space,
  Text,
  TONES,
  type Tone,
  textStyles,
  useTheme,
} from "@ra/ui";
import { FileText, PenTool, Users, Wallet } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { language } from "@/i18n";
import { ActivateDialog } from "./activate-dialog";
import { openApp } from "./api";

/** Famille de couleur de chaque app dans la charte. */
export const APP_TONE: Record<string, Tone> = {
  budget: "mint",
  devis: "honey",
  sign: "peri",
  crm: "clay",
  pilot: "slate",
};

const ICONS = { wallet: Wallet, "file-text": FileText, "pen-tool": PenTool, users: Users };

export function AppIcon({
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

/** App disponible pas encore ouverte : on l'active après vérification, puis elle s'ouvre. */
export function AvailableAppCard({ app }: { app: RaApp }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  return (
    <Card>
      <Header app={app} />
      <Button
        variant="secondary"
        label={t("home.activate", { name: app.name })}
        onPress={() => setAsking(true)}
      />
      <ActivateDialog
        app={asking ? app : null}
        onClose={() => setAsking(false)}
        onActivated={(a) => void openApp(a)}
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
  });
