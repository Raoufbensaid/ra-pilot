/** Blocs de l'accueil : actions rapides, grand bloc Ra Budget, une tuile par app. */
import { quickActions, type RaApp } from "@ra/apps";
import {
  Card,
  type Palette,
  pressStyle,
  radius,
  shadow,
  slab,
  space,
  Text,
  TONES,
  textStyles,
  useReducedMotion,
  useTheme,
} from "@ra/ui";
import { router } from "expo-router";
import { ChevronRight, Plus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { APP_TONE } from "@/features/apps/app-cards";
import { language } from "@/i18n";
import { formatCents } from "@/lib/format";
import type { Dashboard } from "./api";
import type { CrmDashboard } from "./crm";
import type { DevisDashboard } from "./devis";
import { openAppPath } from "./links";
import { monthName } from "./sections";
import type { SignDashboard } from "./sign";

function money(cents: number) {
  return formatCents(cents, language);
}

function toneOf(app: RaApp) {
  return TONES[APP_TONE[app.id] ?? "slate"];
}

// ── Actions rapides ─────────────────────────────────────────────────────────

export function QuickActions({ apps }: { apps: RaApp[] }) {
  const c = useTheme();
  const s = styles(c);
  const reduced = useReducedMotion();
  const list = quickActions(apps);
  if (list.length === 0) return null;
  return (
    <View style={s.actions}>
      {list.map((app) => {
        const action = app.quickAction;
        if (!action) return null;
        const tone = toneOf(app);
        return (
          <Pressable
            key={app.id}
            accessibilityRole="link"
            onPress={() => void openAppPath(app.id, action.path)}
            style={({ pressed }) => [
              s.action,
              { boxShadow: pressed ? shadow.blockPressed : shadow.blockLow },
              pressStyle(pressed, reduced),
            ]}
          >
            <View style={[s.actionIcon, { backgroundColor: tone.face }]}>
              <Plus size={14} color={tone.ink} strokeWidth={2.25} />
            </View>
            <Text style={s.actionText} numberOfLines={2}>
              {action.label[language]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Grand bloc Ra Budget ────────────────────────────────────────────────────

export function BudgetHero({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const d = data.digest;
  const months = d.trend.months;
  const max = Math.max(1, ...months.map((m) => m.cents));
  const mint = TONES.mint;
  return (
    <Card style={s.hero}>
      <View style={s.between}>
        <View style={s.label}>
          <View style={[s.square, { backgroundColor: mint.face }]} />
          <Text style={s.kicker}>{t("dashboard.budgetHero")}</Text>
        </View>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.navigate("/apps/budget" as never)}
          hitSlop={8}
          style={s.label}
        >
          <Text style={s.link}>{t("dashboard.seeDetail")}</Text>
          <ChevronRight size={16} color={c.textSecondary} strokeWidth={1.75} />
        </Pressable>
      </View>
      <View>
        <Text style={s.big}>{money(d.monthCents)}</Text>
        <Text style={s.meta}>
          {d.budget
            ? `${t("dashboard.left")} ${money(d.budget.remainingCents)} · ${t("dashboard.leftOf", {
                percent: Math.round(d.budget.used * 100),
                budget: money(d.budget.budgetCents),
              })}`
            : t("dashboard.noBudgetHint")}
        </Text>
      </View>
      <View
        style={s.bars}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t("dashboard.trendA11y", {
          list: months.map((m) => `${monthName(m.month)} ${money(m.cents)}`).join(", "),
        })}
      >
        {months.map((m, i) => {
          const current = i === months.length - 1;
          return (
            <View key={m.month} style={s.barSlot}>
              <View style={s.barTrack}>
                <View
                  style={[
                    s.bar,
                    {
                      height: `${Math.max(m.cents > 0 ? 4 : 0, Math.round((m.cents / max) * 100))}%`,
                      backgroundColor: current ? mint.edge : mint.face,
                    },
                  ]}
                />
              </View>
              <Text style={[s.barLabel, current && { color: mint.ink }]}>
                {monthName(m.month, "short")}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

// ── Une tuile par app ───────────────────────────────────────────────────────

interface TileData {
  label: string;
  value: string;
  meta: string;
}

function tileFor(
  app: RaApp,
  t: (key: string, o?: Record<string, unknown>) => string,
  data: {
    budget?: Dashboard;
    devis?: DevisDashboard;
    crm?: CrmDashboard;
    sign?: SignDashboard;
  },
): TileData {
  const empty = "—";
  switch (app.id) {
    case "budget": {
      const b = data.budget;
      const budget = b?.digest.budget;
      if (b && budget) {
        return {
          label: t("dashboard.left"),
          value: money(budget.remainingCents),
          meta: t("dashboard.leftOf", {
            percent: Math.round(budget.used * 100),
            budget: money(budget.budgetCents),
          }),
        };
      }
      return {
        label: t("dashboard.spent"),
        value: b ? money(b.digest.monthCents) : empty,
        meta: t("dashboard.noBudget"),
      };
    }
    case "devis": {
      const d = data.devis;
      return {
        label: t("dashboard.devisPending"),
        value: d ? money(d.pendingCents) : empty,
        meta: d ? t("dashboard.devisCount", { count: d.pendingCount }) : "",
      };
    }
    case "sign": {
      const d = data.sign;
      return {
        label: t("dashboard.signWaiting"),
        value: d ? String(d.waitingCount) : empty,
        meta: d ? `${t("dashboard.signSigned")} : ${d.signedMonthCount}` : "",
      };
    }
    case "crm": {
      const d = data.crm;
      return {
        label: t("dashboard.crmPipeline"),
        value: d ? money(d.openCents) : empty,
        meta: d ? t("dashboard.crmDeals", { count: d.openCount }) : "",
      };
    }
    default:
      return { label: app.name, value: empty, meta: "" };
  }
}

export function AppTiles({
  apps,
  ...data
}: {
  apps: RaApp[];
  budget?: Dashboard;
  devis?: DevisDashboard;
  crm?: CrmDashboard;
  sign?: SignDashboard;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const reduced = useReducedMotion();
  return (
    <View style={s.tiles}>
      {apps.map((app) => {
        const tone = toneOf(app);
        const tile = tileFor(app, t as never, data);
        return (
          <Pressable
            key={app.id}
            accessibilityRole="link"
            accessibilityLabel={`${app.name} · ${tile.label} ${tile.value}`}
            onPress={() => router.navigate(`/apps/${app.id}` as never)}
            style={({ pressed }) => [
              s.tile,
              { boxShadow: pressed ? shadow.blockPressed : slab(tone.edge, 3) },
              pressStyle(pressed, reduced),
            ]}
          >
            <View style={s.label}>
              <View style={[s.square, { backgroundColor: tone.face }]} />
              <Text style={s.tileApp}>{app.name}</Text>
            </View>
            <Text style={s.tileLabel}>{tile.label}</Text>
            <Text style={s.tileValue}>{tile.value}</Text>
            {tile.meta ? <Text style={[s.meta, { color: tone.ink }]}>{tile.meta}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    label: { flexDirection: "row", alignItems: "center", gap: 6 },
    square: { width: 10, height: 10, borderRadius: 3 },
    kicker: { ...textStyles.meta, color: c.textSecondary },
    link: { ...textStyles.meta, color: c.textSecondary },
    meta: { ...textStyles.meta, color: c.textFaint },
    big: { ...textStyles.display, color: c.text, fontVariant: ["tabular-nums"] },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
    action: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 150,
      minWidth: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      paddingHorizontal: space.md,
      paddingVertical: space.md,
      borderRadius: radius.md,
      backgroundColor: c.surface,
    },
    actionIcon: {
      width: 24,
      height: 24,
      borderRadius: radius.xs,
      alignItems: "center",
      justifyContent: "center",
    },
    actionText: { ...textStyles.label, color: c.text, flexShrink: 1 },
    hero: { flexGrow: 1.7, flexShrink: 1, flexBasis: 420, minWidth: 0 },
    bars: { flexDirection: "row", gap: space.sm, height: 140, marginTop: space.xs },
    barSlot: { flex: 1, gap: 6 },
    barTrack: { flex: 1, justifyContent: "flex-end" },
    bar: { width: "100%", borderTopLeftRadius: 6, borderTopRightRadius: 6 },
    barLabel: { ...textStyles.meta, fontSize: 11, color: c.textFaint, textAlign: "center" },
    tiles: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
    tile: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 200,
      minWidth: 0,
      gap: 4,
      padding: space.md,
      borderRadius: radius.md,
      backgroundColor: c.surface,
    },
    tileApp: { ...textStyles.meta, color: c.textSecondary },
    tileLabel: { ...textStyles.meta, color: c.textFaint, marginTop: space.xs },
    tileValue: { ...textStyles.h3, fontSize: 24, color: c.text, fontVariant: ["tabular-nums"] },
  });
