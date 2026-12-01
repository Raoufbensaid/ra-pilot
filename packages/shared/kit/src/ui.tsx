/**
 * Composants métier communs : page, en-tête, listes, filtres, recherche,
 * champs (sélection, montant, date), badges, indicateurs, graphique en barres,
 * états vides et d'erreur, export CSV.
 */
import {
  Button,
  Card,
  DatePicker,
  Field,
  Notice,
  type Palette,
  radius,
  shadow,
  slab,
  space,
  Text,
  TextInput,
  textStyles,
  useTheme,
} from "@ra/ui";
import { CalendarDays, ChevronDown, ChevronRight, Inbox, Search } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";
import { useWide } from "./shell";

// ── Page ────────────────────────────────────────────────────────────────────

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  const wide = useWide();
  return (
    <ScrollView
      contentContainerStyle={[base.scroll, { padding: wide ? space.xl : space.lg }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[base.column, narrow && { maxWidth: 640 }]}>{children}</View>
    </ScrollView>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  const c = useTheme();
  return (
    <View style={base.header}>
      <View style={base.headerText}>
        <Text style={[textStyles.display, { color: c.text }]} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text style={[textStyles.body, { color: c.textSecondary }]}>{subtitle}</Text>
        ) : null}
      </View>
      {actions ? <View style={base.actions}>{actions}</View> : null}
    </View>
  );
}

export function Section({
  title,
  right,
  children,
}: {
  title: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: space.sm }}>
      <View style={base.between}>
        <Text style={[textStyles.kicker, { color: c.textSecondary }]}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

// ── États ───────────────────────────────────────────────────────────────────

export function Loading() {
  const c = useTheme();
  return (
    <View style={base.center}>
      <ActivityIndicator color={c.accent} />
    </View>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  const c = useTheme();
  return (
    <Card>
      <View style={base.empty}>
        <Inbox size={28} color={c.textFaint} strokeWidth={1.5} />
        <Text style={[textStyles.label, { color: c.text, textAlign: "center" }]}>{title}</Text>
        {body ? (
          <Text style={[textStyles.body, { color: c.textSecondary, textAlign: "center" }]}>
            {body}
          </Text>
        ) : null}
        {action}
      </View>
    </Card>
  );
}

/** Code d'erreur métier renvoyé par la base (« forbidden », « not_found »…). */
export function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const message = String((error as { message?: unknown }).message ?? "");
    if (/network|fetch/i.test(message)) return "network";
    if (/^[a-z_]+$/.test(message)) return message;
    const code = (error as { code?: unknown }).code;
    if (code === "42501") return "forbidden";
  }
  return "generic";
}

/** Message lisible ; l'app peut fournir ses propres codes (clé i18n « <app>.errors.<code> »). */
export function useErrorText(appKey?: string): (error: unknown) => string {
  const { t, i18n } = useTranslation();
  return (error) => {
    const code = errorCode(error);
    if (appKey && i18n.exists(`${appKey}.errors.${code}`)) return t(`${appKey}.errors.${code}`);
    if (i18n.exists(`kit.errors.${code}`)) return t(`kit.errors.${code}`);
    if (code.startsWith("invalid_")) return t("kit.errors.invalid_input");
    return t("kit.errors.generic");
  };
}

export function ErrorNotice({ error, appKey }: { error: unknown; appKey?: string }) {
  const text = useErrorText(appKey);
  if (!error) return null;
  return <Notice tone="error" text={text(error)} />;
}

// ── Indicateurs ─────────────────────────────────────────────────────────────

export type Tone = "neutral" | "accent" | "ok" | "warning" | "danger";

function toneColors(c: Palette, tone: Tone) {
  switch (tone) {
    case "accent":
      return { bg: c.accentSoft, ink: c.onAccentSoft, edge: c.accentEdge };
    case "ok":
      return { bg: c.okBg, ink: c.okInk, edge: c.okEdge };
    case "warning":
      return { bg: c.warningSoft, ink: c.warning, edge: c.edge };
    case "danger":
      return { bg: "#FBE3DF", ink: c.danger, edge: "#F2C2BA" };
    default:
      return { bg: c.background, ink: c.textSecondary, edge: c.edge };
  }
}

export function Badge({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  const c = useTheme();
  const t = toneColors(c, tone);
  return (
    <View style={[base.badge, { backgroundColor: t.bg }]}>
      <Text style={[textStyles.meta, { fontSize: 12, color: t.ink }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function Kpi({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
}) {
  const c = useTheme();
  const t = toneColors(c, tone);
  const highlighted = tone !== "neutral";
  return (
    <View
      style={[
        base.kpi,
        {
          backgroundColor: highlighted ? t.bg : c.surface,
          boxShadow: highlighted ? slab(t.edge, 3) : shadow.blockLow,
        },
      ]}
    >
      <Text style={[textStyles.meta, { color: highlighted ? t.ink : c.textSecondary }]}>
        {label}
      </Text>
      <Text style={[base.kpiValue, { color: highlighted ? t.ink : c.text }]}>{value}</Text>
      {hint ? (
        <Text style={[textStyles.meta, { color: highlighted ? t.ink : c.textFaint }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function KpiRow({ children }: { children: ReactNode }) {
  return <View style={base.kpiRow}>{children}</View>;
}

/** Graphique en barres horizontales, valeurs déjà formatées. */
export function Bars({
  data,
  format,
}: {
  data: { label: string; value: number }[];
  format: (v: number) => string;
}) {
  const c = useTheme();
  const max = Math.max(1, ...data.map((d) => Math.abs(d.value)));
  return (
    <View
      style={{ gap: space.sm }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={data.map((d) => `${d.label} ${format(d.value)}`).join(", ")}
    >
      {data.map((d) => (
        <View key={d.label} style={{ gap: 4 }}>
          <View style={base.between}>
            <Text style={[textStyles.body, { color: c.text, flexShrink: 1 }]} numberOfLines={1}>
              {d.label}
            </Text>
            <Text style={[textStyles.body, { color: c.text, fontVariant: ["tabular-nums"] }]}>
              {format(d.value)}
            </Text>
          </View>
          <View style={[base.track, { backgroundColor: c.background }]}>
            <View
              style={[
                base.fill,
                {
                  width: `${Math.round((Math.abs(d.value) / max) * 100)}%`,
                  backgroundColor: c.accentEdge,
                },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

// ── Listes ──────────────────────────────────────────────────────────────────

export function ListRow({
  title,
  meta,
  right,
  onPress,
  leading,
}: {
  title: string;
  meta?: string;
  right?: ReactNode;
  onPress?: () => void;
  leading?: ReactNode;
}) {
  const c = useTheme();
  const content = (
    <>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[textStyles.label, { color: c.text }]} numberOfLines={2}>
          {title}
        </Text>
        {meta ? (
          <Text style={[textStyles.meta, { color: c.textFaint }]} numberOfLines={2}>
            {meta}
          </Text>
        ) : null}
      </View>
      {right}
      {onPress ? <ChevronRight size={18} color={c.textFaint} strokeWidth={1.75} /> : null}
    </>
  );
  if (!onPress) return <View style={[base.row, { borderTopColor: c.border }]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [base.row, { borderTopColor: c.border }, pressed && { opacity: 0.6 }]}
    >
      {content}
    </Pressable>
  );
}

export function ListCard({ children }: { children: ReactNode }) {
  return <Card style={base.listCard}>{children}</Card>;
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  return (
    <View style={[base.search, { backgroundColor: c.surface, boxShadow: shadow.blockLow }]}>
      <Search size={16} color={c.textFaint} strokeWidth={1.75} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder ?? t("kit.search")}
        placeholderTextColor={c.textFaint}
        accessibilityLabel={placeholder ?? t("kit.search")}
        style={[textStyles.body, { flex: 1, color: c.text, paddingVertical: 10 }]}
      />
    </View>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const c = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={base.chips}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[
              base.chip,
              {
                backgroundColor: on ? c.primary : c.surface,
                boxShadow: on ? undefined : shadow.blockLow,
              },
            ]}
          >
            <Text style={[textStyles.meta, { color: on ? c.onPrimary : c.textSecondary }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Filtre « tout le texte » sans accents ni majuscules. */
export function matches(text: string, query: string): boolean {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase();
  return norm(text).includes(norm(query.trim()));
}

// ── Champs ──────────────────────────────────────────────────────────────────

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
}: {
  label: string;
  value: T | null;
  options: { value: T; label: string; hint?: string }[];
  onChange: (v: T) => void;
  placeholder?: string;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const current = options.find((o) => o.value === value);
  const shown = query
    ? options.filter((o) => matches(`${o.label} ${o.hint ?? ""}`, query))
    : options;
  return (
    <View style={{ gap: space.xs }}>
      <Text style={[textStyles.meta, { color: c.textSecondary }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => setOpen(true)}
        style={[base.select, { backgroundColor: c.surface, borderColor: c.edge }]}
      >
        <Text
          style={[textStyles.body, { flex: 1, color: current ? c.text : c.textFaint }]}
          numberOfLines={1}
        >
          {current?.label ?? placeholder ?? t("kit.choose")}
        </Text>
        <ChevronDown size={16} color={c.textFaint} strokeWidth={1.75} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={base.scrim}>
          <View style={[base.sheet, { backgroundColor: c.surface }]}>
            <Text style={[textStyles.title, { color: c.text }]}>{label}</Text>
            {options.length > 8 ? <SearchBox value={query} onChange={setQuery} /> : null}
            <ScrollView style={{ maxHeight: 360 }}>
              {shown.map((o) => (
                <Pressable
                  key={o.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: o.value === value }}
                  onPress={() => {
                    onChange(o.value);
                    setOpen(false);
                    setQuery("");
                  }}
                  style={[
                    base.option,
                    { borderTopColor: c.border },
                    o.value === value && { backgroundColor: c.background },
                  ]}
                >
                  <Text style={[textStyles.body, { color: c.text }]}>{o.label}</Text>
                  {o.hint ? (
                    <Text style={[textStyles.meta, { color: c.textFaint }]}>{o.hint}</Text>
                  ) : null}
                </Pressable>
              ))}
              {shown.length === 0 ? (
                <Text style={[textStyles.body, { color: c.textFaint, padding: space.md }]}>
                  {t("kit.noResult")}
                </Text>
              ) : null}
            </ScrollView>
            <Button variant="ghost" label={t("kit.close")} onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

/** Date « AAAA-MM-JJ » : saisie ou calendrier. */
export function DateField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  error?: string;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.sm }}>
      <View style={{ flex: 1 }}>
        <Field
          label={label}
          value={value}
          onChangeText={onChange}
          placeholder="2026-12-31"
          error={error}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("kit.choose")}
        onPress={() => setOpen(true)}
        style={[base.calendar, { backgroundColor: c.surface, boxShadow: shadow.blockLow }]}
      >
        <CalendarDays size={18} color={c.text} strokeWidth={1.75} />
      </Pressable>
      <DatePicker
        value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : new Date().toISOString().slice(0, 10)}
        open={open}
        onChange={(v) => {
          onChange(v);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
        labels={{ choose: t("kit.choose"), cancel: t("kit.cancel") }}
      />
    </View>
  );
}

export const isIsoDate = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

export function FormActions({ children }: { children: ReactNode }) {
  return <View style={base.formActions}>{children}</View>;
}

// ── Export ──────────────────────────────────────────────────────────────────

/** Télécharge un fichier CSV (web) ou le partage (téléphone). */
export async function downloadCsv(filename: string, csv: string): Promise<void> {
  if (Platform.OS === "web") {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.replace(/[^A-Za-z0-9._-]/g, "_");
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ title: filename, message: csv });
}

const base = StyleSheet.create({
  scroll: { flexGrow: 1 },
  column: { width: "100%", maxWidth: 1120, alignSelf: "center", gap: space.lg },
  header: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: space.md },
  headerText: { flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: 4 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  between: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: space.sm,
  },
  center: { padding: space.xl, alignItems: "center" },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.lg },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    alignSelf: "flex-start",
  },
  kpiRow: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  kpi: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 170,
    minWidth: 0,
    padding: space.md,
    borderRadius: radius.md,
    gap: 4,
  },
  kpiValue: { ...textStyles.h3, fontSize: 24, fontVariant: ["tabular-nums"] },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  listCard: { paddingVertical: space.xs, gap: 0 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
  },
  chips: { gap: space.sm, paddingVertical: 2 },
  chip: { paddingHorizontal: space.md, paddingVertical: 7, borderRadius: radius.pill },
  select: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    paddingVertical: 12,
  },
  scrim: {
    flex: 1,
    backgroundColor: "rgba(22, 25, 34, 0.45)",
    justifyContent: "center",
    padding: space.lg,
  },
  sheet: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
    boxShadow: shadow.block,
  },
  option: {
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  calendar: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  formActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    justifyContent: "flex-end",
  },
});
