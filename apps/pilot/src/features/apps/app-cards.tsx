/**
 * Cartes d'apps du portail : une app ouverte (avec son résumé pour Ra Budget),
 * une app à activer, ou une ligne « Prévu » pour les apps à venir.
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
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { language } from "@/i18n";
import { formatCents } from "@/lib/format";
import { openApp, useActivateAndOpen, useBudgetSummary } from "./api";

/** Famille de couleur de chaque app dans la charte. */
const APP_TONE: Record<string, Tone> = {
  budget: "mint",
  devis: "honey",
  sign: "peri",
  crm: "clay",
  pilot: "slate",
};

const ICONS = { wallet: Wallet, "file-text": FileText, "pen-tool": PenTool, users: Users };

function AppIcon({ app, size = 36 }: { app: RaApp; size?: number }) {
  const tone = TONES[APP_TONE[app.id] ?? "slate"];
  const Icon = ICONS[app.icon as keyof typeof ICONS] ?? Wallet;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size > 30 ? radius.sm : radius.xs,
        backgroundColor: tone.face,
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

function BudgetLines() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const summary = useBudgetSummary(true);
  if (!summary.data) return null;
  const { monthCents, pendingTeams, actionsWaiting } = summary.data;
  const todo = [
    actionsWaiting > 0 ? t("home.budget.notifications", { count: actionsWaiting }) : null,
    pendingTeams > 0 ? t("home.budget.invitations", { count: pendingTeams }) : null,
  ].filter(Boolean);
  return (
    <View>
      <View style={s.row}>
        <Text style={s.label}>{t("home.budget.month")}</Text>
        <Text style={s.value}>{formatCents(monthCents, language)}</Text>
      </View>
      <View style={s.row}>
        <Text style={s.label}>{t("home.budget.todo")}</Text>
        {todo.length > 0 ? (
          <Text style={[s.pill, { backgroundColor: TONES.mint.face, color: TONES.mint.ink }]}>
            {todo.join(" · ")}
          </Text>
        ) : (
          <Text style={s.value}>{t("home.budget.nothing")}</Text>
        )}
      </View>
    </View>
  );
}

/** App déjà ouverte : son résumé et le bouton pour l'ouvrir. */
export function ActiveAppCard({ app }: { app: RaApp }) {
  const { t } = useTranslation();
  return (
    <Card>
      <Header app={app} />
      {app.id === "budget" ? <BudgetLines /> : null}
      <Button label={t("home.open", { name: app.name })} onPress={() => void openApp(app)} />
    </Card>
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
  });
