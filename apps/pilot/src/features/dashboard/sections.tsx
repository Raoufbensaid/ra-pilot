/** Sections du tableau de bord : À traiter, chiffres clés, tendance, catégories, À retenir. */
import { CATEGORY_LABELS, type CategoryId, categoryTone } from "@ra/core";
import type { CategoryKey, DashboardDigest } from "@ra/insights";
import {
  Card,
  type Palette,
  radius,
  shadow,
  slab,
  space,
  Text,
  TONES,
  ToneChip,
  textStyles,
  useTheme,
} from "@ra/ui";
import type { TFunction } from "i18next";
import { ChevronRight, Lightbulb } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Pressable, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Line, Rect, Text as SvgText } from "react-native-svg";
import { language } from "@/i18n";
import { formatCents } from "@/lib/format";
import type { Dashboard, DashboardAction } from "./api";
import type { CrmDashboard } from "./crm";
import type { DevisDashboard } from "./devis";
import { actionPath, openAppPath, openBudgetPath } from "./links";
import type { SignDashboard } from "./sign";

const MINT = TONES.mint;
const HONEY = TONES.honey;
const CLAY = TONES.clay;
const PERI = TONES.peri;

function money(cents: number) {
  return formatCents(cents, language);
}

/** « 2026-10 » → « octobre ». */
export function monthName(month: string, style: "long" | "short" = "long"): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, 1).toLocaleDateString(language, { month: style });
}

function categoryName(key: CategoryKey, unclassified: string): string {
  return key === "unclassified" ? unclassified : CATEGORY_LABELS[key as CategoryId][language];
}

// ── À traiter ───────────────────────────────────────────────────────────────

function actionText(t: TFunction, a: DashboardAction): string {
  return t(`dashboard.actions.${a.kind}`, {
    title: a.title ?? "",
    amount: a.amountCents !== null ? money(a.amountCents) : "",
    person: a.person ?? "",
  });
}

/** Une ligne « À traiter », quelle que soit l'app d'où elle vient. */
interface TodoItem {
  key: string;
  tone: string;
  text: string;
  meta: string;
  open: () => void;
}

/** Au plus 10 lignes, toutes apps confondues. */
const TODO_MAX = 10;

export function TodoCard({
  budget,
  devis,
  crm,
  sign,
  style,
}: {
  style?: StyleProp<ViewStyle>;
  budget: Dashboard | undefined;
  devis: DevisDashboard | undefined;
  crm: CrmDashboard | undefined;
  sign: SignDashboard | undefined;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const items: TodoItem[] = [
    ...(budget?.actions ?? []).map((a, i) => ({
      key: `b-${a.kind}-${a.teamId}-${a.expenseId ?? i}`,
      tone: MINT.edge,
      text: actionText(t, a),
      meta: `${a.teamName} · Ra Budget`,
      open: () => void openBudgetPath(actionPath(a)),
    })),
    ...(devis?.actions ?? []).map((a) => ({
      key: `d-${a.quoteId}`,
      tone: HONEY.edge,
      text: t("dashboard.actions.quote_to_follow_up", {
        number: a.number,
        client: a.clientName,
        amount: money(a.amountCents),
      }),
      meta: `${t("dashboard.validUntil", { date: dayName(a.validUntil) })} · Ra Devis`,
      open: () => void openAppPath("devis", `/quote/${a.quoteId}`),
    })),
    ...(crm?.actions ?? []).map((a) => ({
      key: `c-${a.taskId}`,
      tone: CLAY.edge,
      text: t("dashboard.actions.crm_task_due", { title: a.title }),
      meta: `${t("dashboard.dueOn", { date: dayName(a.dueOn) })}${a.contactName ? ` · ${a.contactName}` : ""} · Ra CRM`,
      open: () => void openAppPath("crm", "/"),
    })),
    ...(sign?.actions ?? []).map((a) => ({
      key: `s-${a.requestId}`,
      tone: PERI.edge,
      text: t("dashboard.actions.signature_to_follow_up", {
        signer: a.signerName,
        title: a.title,
      }),
      meta: `${t("dashboard.signUntil", { date: dayName(a.expiresOn) })} · Ra Sign`,
      open: () => void openAppPath("sign", `/request/${a.requestId}`),
    })),
  ];
  const total =
    (budget?.actionCount ?? 0) +
    (devis?.actionCount ?? 0) +
    (crm?.actionCount ?? 0) +
    (sign?.actionCount ?? 0);
  const shown = items.slice(0, TODO_MAX);
  const more = total - shown.length;
  return (
    <Card style={style}>
      <View style={s.between}>
        <Text style={s.cardTitle}>{t("dashboard.todo")}</Text>
        {total > 0 ? (
          <Text style={[s.count, { backgroundColor: TONES.honey.face, color: TONES.honey.ink }]}>
            {total}
          </Text>
        ) : null}
      </View>
      {shown.length === 0 ? (
        <Text style={s.muted}>{t("dashboard.nothingTodo")}</Text>
      ) : (
        <View>
          {shown.map((item, i) => (
            <Pressable
              key={item.key}
              accessibilityRole="link"
              onPress={item.open}
              style={({ pressed }) => [s.action, i > 0 && s.divider, pressed && { opacity: 0.6 }]}
            >
              <View style={[s.square, { backgroundColor: item.tone }]} />
              <View style={s.flex}>
                <Text style={s.actionText}>{item.text}</Text>
                <Text style={s.meta}>{item.meta}</Text>
              </View>
              <ChevronRight size={18} color={c.textFaint} strokeWidth={1.75} />
            </Pressable>
          ))}
          {more > 0 ? (
            <View style={[s.action, s.divider]}>
              <Text style={[s.meta, s.flex]}>{t("dashboard.moreTodo", { count: more })}</Text>
            </View>
          ) : null}
        </View>
      )}
    </Card>
  );
}

/** « 2026-12-15 » → « 15 déc. ». */
function dayName(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1).toLocaleDateString(language, {
    day: "numeric",
    month: "short",
  });
}

// ── Chiffres de Ra Devis ────────────────────────────────────────────────────

export function DevisKpis({ data }: { data: DevisDashboard }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>Ra Devis</Text>
      <View style={s.grid}>
        <Tile label={t("dashboard.devisPending")} value={money(data.pendingCents)} tone="honey">
          <Text style={[s.meta, { color: HONEY.ink }]}>
            {t("dashboard.devisCount", { count: data.pendingCount })}
          </Text>
        </Tile>
        <Tile label={t("dashboard.devisAccepted")} value={money(data.acceptedMonthCents)}>
          <Text style={s.meta}>
            {t("dashboard.devisCount", { count: data.acceptedMonthCount })}
          </Text>
        </Tile>
        <Tile
          label={t("dashboard.devisRate")}
          value={data.acceptanceRate === null ? "—" : `${Math.round(data.acceptanceRate * 100)} %`}
        >
          <Text style={s.meta}>{t("dashboard.devisRateHint")}</Text>
        </Tile>
      </View>
    </View>
  );
}

// ── Chiffres de Ra CRM ──────────────────────────────────────────────────────

export function CrmKpis({ data }: { data: CrmDashboard }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>Ra CRM</Text>
      <View style={s.grid}>
        <Tile label={t("dashboard.crmPipeline")} value={money(data.openCents)} tone="clay">
          <Text style={[s.meta, { color: CLAY.ink }]}>
            {t("dashboard.crmDeals", { count: data.openCount })}
          </Text>
        </Tile>
        <Tile label={t("dashboard.crmWon")} value={money(data.wonMonthCents)}>
          <Text style={s.meta}>{t("dashboard.crmDeals", { count: data.wonMonthCount })}</Text>
        </Tile>
        <Tile label={t("dashboard.crmOverdue")} value={String(data.overdueCount)}>
          <Text style={s.meta}>{t("dashboard.crmOverdueHint")}</Text>
        </Tile>
      </View>
    </View>
  );
}

// ── Chiffres de Ra Sign ─────────────────────────────────────────────────────

export function SignKpis({ data }: { data: SignDashboard }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>Ra Sign</Text>
      <View style={s.grid}>
        <Tile label={t("dashboard.signWaiting")} value={String(data.waitingCount)} tone="peri">
          <Text style={[s.meta, { color: PERI.ink }]}>
            {t("dashboard.signDocs", { count: data.waitingCount })}
          </Text>
        </Tile>
        <Tile label={t("dashboard.signSigned")} value={String(data.signedMonthCount)}>
          <Text style={s.meta}>{t("dashboard.signDocs", { count: data.signedMonthCount })}</Text>
        </Tile>
      </View>
    </View>
  );
}

// ── Chiffres clés ───────────────────────────────────────────────────────────

function Tile({
  label,
  value,
  children,
  tone,
}: {
  label: string;
  value: string;
  children?: React.ReactNode;
  /** Tuile mise en avant, à la couleur de son app. */
  tone?: "mint" | "honey" | "clay" | "peri";
}) {
  const c = useTheme();
  const s = styles(c);
  const colors = tone ? TONES[tone] : null;
  return (
    <View
      style={[
        s.tile,
        colors
          ? { backgroundColor: colors.face, boxShadow: slab(colors.edge, 3) }
          : { backgroundColor: c.surface, boxShadow: shadow.blockLow },
      ]}
    >
      <Text style={[s.tileLabel, colors && { color: colors.ink }]}>{label}</Text>
      <Text style={[s.tileValue, colors && { color: colors.ink }]}>{value}</Text>
      {children}
    </View>
  );
}

export function Kpis({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const d = data.digest;
  const ratio = d.comparison.ratio;
  const budget = d.budget;
  const overForecast = budget ? d.projectionCents > budget.budgetCents : false;
  return (
    <View style={s.grid}>
      <Tile label={t("dashboard.spent")} value={money(d.monthCents)}>
        {ratio === null ? (
          <Text style={s.meta}>{t("dashboard.noCompare")}</Text>
        ) : (
          <Text style={[s.delta, { color: ratio > 0 ? c.warning : c.okInk }]}>
            {t("dashboard.vsLast", {
              sign: ratio > 0 ? "↑" : "↓",
              percent: Math.round(Math.abs(ratio) * 100),
              month: monthName(previousMonth(d.month)),
            })}
          </Text>
        )}
      </Tile>
      {budget ? (
        <Tile label={t("dashboard.left")} value={money(budget.remainingCents)}>
          <View style={s.track}>
            <View
              style={[
                s.fill,
                {
                  width: `${Math.min(100, Math.round(budget.used * 100))}%`,
                  backgroundColor: budget.level === "over" ? c.danger : MINT.edge,
                },
              ]}
            />
          </View>
          <Text style={s.meta}>
            {t("dashboard.leftOf", {
              percent: Math.round(budget.used * 100),
              budget: money(budget.budgetCents),
            })}
          </Text>
        </Tile>
      ) : (
        <Tile label={t("dashboard.left")} value={t("dashboard.noBudget")}>
          <Text style={s.meta}>{t("dashboard.noBudgetHint")}</Text>
        </Tile>
      )}
      <Tile label={t("dashboard.projection")} value={money(d.projectionCents)}>
        <Text
          style={[
            s.delta,
            { color: budget ? (overForecast ? c.warning : c.okInk) : c.textSecondary },
          ]}
        >
          {budget
            ? overForecast
              ? t("dashboard.over")
              : t("dashboard.under")
            : t("dashboard.atPace")}
        </Text>
      </Tile>
      <Tile label={t("dashboard.teams")} value={money(data.owedCents)} tone="mint">
        <Text style={[s.meta, { color: MINT.ink }]}>
          {data.oweCents > 0
            ? t("dashboard.youOwe", { amount: money(data.oweCents) })
            : t("dashboard.youOweNothing")}
        </Text>
      </Tile>
    </View>
  );
}

/** « 2026-11 » → « 2026-10 ». */
export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const date = new Date(y ?? 2000, (m ?? 1) - 2, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

// ── Tendance sur 6 mois ─────────────────────────────────────────────────────

export function TrendCard({ digest }: { digest: DashboardDigest }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const months = digest.trend.months;
  const max = Math.max(1, digest.trend.averageCents, ...months.map((m) => m.cents));
  const W = 300;
  const H = 130;
  const base = 104;
  const top = 12;
  const slot = W / months.length;
  const bar = Math.min(28, slot * 0.55);
  const y = (cents: number) => base - ((base - top) * cents) / max;
  const avgY = y(digest.trend.averageCents);
  return (
    <Card style={s.half}>
      <View>
        <Text style={s.cardTitle}>{t("dashboard.trend")}</Text>
        <Text style={s.meta}>
          {t("dashboard.average", { amount: money(digest.trend.averageCents) })}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={t("dashboard.trendA11y", {
          list: months.map((m) => `${monthName(m.month)} ${money(m.cents)}`).join(", "),
        })}
      >
        <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
          <Line x1={0} y1={base} x2={W} y2={base} stroke={c.edge} strokeWidth={1} />
          {months.map((m, i) => {
            const current = i === months.length - 1;
            const h = Math.max(m.cents > 0 ? 3 : 0, base - y(m.cents));
            const x = i * slot + (slot - bar) / 2;
            return (
              <Rect
                key={m.month}
                x={x}
                y={base - h}
                width={bar}
                height={h}
                rx={4}
                fill={current ? MINT.edge : c.edge}
              />
            );
          })}
          <Line
            x1={0}
            y1={avgY}
            x2={W}
            y2={avgY}
            stroke={c.textFaint}
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          {months.map((m, i) => (
            <SvgText
              key={`l-${m.month}`}
              x={i * slot + slot / 2}
              y={H - 6}
              fontSize={11}
              textAnchor="middle"
              fontFamily="SpaceGrotesk_500Medium"
              fill={i === months.length - 1 ? MINT.ink : c.textFaint}
            >
              {monthName(m.month, "short")}
            </SvgText>
          ))}
        </Svg>
      </View>
    </Card>
  );
}

// ── Où part ton argent ──────────────────────────────────────────────────────

export function CategoriesCard({ digest }: { digest: DashboardDigest }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const list = digest.topCategories;
  const max = Math.max(1, ...list.map((x) => x.cents));
  return (
    <Card style={s.half}>
      <View>
        <Text style={s.cardTitle}>{t("dashboard.categories")}</Text>
        <Text style={s.meta}>
          {list.length > 0
            ? t("dashboard.categoriesSub", { month: monthName(digest.month), count: list.length })
            : monthName(digest.month)}
        </Text>
      </View>
      {list.length === 0 ? (
        <Text style={s.muted}>{t("dashboard.noCategories")}</Text>
      ) : (
        list.map((x) => (
          <View key={x.category} style={s.catRow}>
            <View style={s.between}>
              <View style={s.catName}>
                <ToneChip
                  tone={x.category === "unclassified" ? "slate" : categoryTone(x.category)}
                  size={14}
                />
                <Text style={s.body}>{categoryName(x.category, t("dashboard.unclassified"))}</Text>
              </View>
              <Text style={s.amount}>{money(x.cents)}</Text>
            </View>
            <View style={s.track}>
              <View
                style={[
                  s.fill,
                  { width: `${Math.round((x.cents / max) * 100)}%`, backgroundColor: c.primary },
                ]}
              />
            </View>
          </View>
        ))
      )}
    </Card>
  );
}

// ── À retenir ───────────────────────────────────────────────────────────────

export function InsightCard({ digest }: { digest: DashboardDigest }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const i = digest.insight;
  if (!i) return null;
  return (
    <View style={[s.insight, { backgroundColor: c.surface, boxShadow: shadow.blockLow }]}>
      <Lightbulb size={20} color={c.focus} strokeWidth={1.75} />
      <View style={s.flex}>
        <Text style={s.cardTitle}>{t("dashboard.insightTitle")}</Text>
        <Text style={s.secondary}>
          {t("dashboard.insight", {
            category: categoryName(i.category, t("dashboard.unclassified")),
            percent: Math.round(i.ratio * 100),
            average: money(i.averageCents),
          })}
        </Text>
      </View>
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    cardTitle: { ...textStyles.label, color: c.text },
    muted: { ...textStyles.body, color: c.textMuted },
    secondary: { ...textStyles.body, color: c.textSecondary },
    body: { ...textStyles.body, color: c.text },
    meta: { ...textStyles.meta, color: c.textFaint },
    count: {
      ...textStyles.meta,
      paddingHorizontal: 10,
      paddingVertical: 2,
      borderRadius: radius.pill,
      overflow: "hidden",
    },
    action: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: 10 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.edge },
    square: { width: 8, height: 8, borderRadius: 2 },
    actionText: { ...textStyles.body, color: c.text, lineHeight: 22 },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
    tile: {
      flexGrow: 1,
      flexBasis: 150,
      borderRadius: radius.md,
      padding: space.md,
      gap: 4,
    },
    tileLabel: { ...textStyles.meta, color: c.textSecondary },
    tileValue: { ...textStyles.h3, fontSize: 24, color: c.text, fontVariant: ["tabular-nums"] },
    delta: { ...textStyles.meta },
    track: { height: 6, borderRadius: 3, backgroundColor: c.background, overflow: "hidden" },
    fill: { height: 6, borderRadius: 3 },
    half: { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0 },
    catRow: { gap: 4 },
    catName: { flexDirection: "row", alignItems: "center", gap: space.sm },
    amount: { ...textStyles.body, color: c.text, fontVariant: ["tabular-nums"] },
    section: { gap: space.sm },
    sectionTitle: { ...textStyles.kicker, color: c.textSecondary },
    insight: {
      flexDirection: "row",
      gap: space.sm,
      padding: space.md,
      borderRadius: radius.md,
      alignItems: "flex-start",
    },
  });
