/** Liste des devis : chiffres du moment, puis chaque devis avec son statut. */
import { quoteState } from "@ra/devis-core";
import {
  Button,
  Card,
  Notice,
  type Palette,
  radius,
  shadow,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import { router } from "expo-router";
import { ChevronRight, Plus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useClients, useCompany, useQuotes } from "@/features/api";
import { Heading, Screen, StatePill } from "@/features/ui";
import { language } from "@/i18n";
import { formatCents, formatDate, todayIso } from "@/lib/format";

export default function QuotesScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const quotes = useQuotes();
  const clients = useClients();
  const company = useCompany();
  const today = todayIso();
  const month = today.slice(0, 7);
  const list = quotes.data ?? [];
  const names = new Map((clients.data ?? []).map((cl) => [cl.id, cl.name]));
  const pending = list.filter((q) => quoteState(q.status, q.validUntil, today) === "sent");
  const acceptedMonth = list.filter(
    (q) => q.status === "accepted" && (q.respondedAt ?? "").slice(0, 7) === month,
  );
  const sum = (xs: typeof list) => xs.reduce((n, q) => n + q.ttcCents, 0);
  const companyMissing = company.isSuccess && !company.data?.name;

  return (
    <Screen>
      <Heading kicker={t("quotes.kicker")} title={t("quotes.title")} />

      {companyMissing ? (
        <Card tone="accent">
          <Text style={s.body}>{t("quotes.companyHint")}</Text>
          <Button
            variant="secondary"
            label={t("quotes.companyAction")}
            onPress={() => router.push("/company")}
          />
        </Card>
      ) : null}

      <View style={s.tiles}>
        <View style={s.tile}>
          <Text style={s.tileLabel}>{t("quotes.pending")}</Text>
          <Text style={s.tileValue}>{formatCents(sum(pending), language)}</Text>
          <Text style={s.meta}>
            {pending.length} · {t("state.sent").toLowerCase()}
          </Text>
        </View>
        <View style={s.tile}>
          <Text style={s.tileLabel}>{t("quotes.acceptedMonth")}</Text>
          <Text style={s.tileValue}>{formatCents(sum(acceptedMonth), language)}</Text>
          <Text style={s.meta}>
            {acceptedMonth.length} · {t("state.accepted").toLowerCase()}
          </Text>
        </View>
      </View>

      <Button
        label={t("quotes.new")}
        icon={<Plus size={18} color={c.onPrimary} strokeWidth={1.75} />}
        onPress={() => router.push("/quote/edit")}
      />

      {quotes.isPending ? <ActivityIndicator color={c.accent} /> : null}
      {quotes.isError ? <Notice tone="error" text={t("quotes.loadError")} /> : null}
      {quotes.isSuccess && list.length === 0 ? (
        <Text style={s.muted}>{t("quotes.empty")}</Text>
      ) : null}

      {list.length > 0 ? (
        <Card style={s.list}>
          {list.map((q, i) => (
            <Pressable
              key={q.id}
              accessibilityRole="link"
              onPress={() => router.push(`/quote/${q.id}`)}
              style={({ pressed }) => [s.row, i > 0 && s.divider, pressed && { opacity: 0.6 }]}
            >
              <View style={s.flex}>
                <Text style={s.name}>
                  {q.client?.name ??
                    (q.clientId ? names.get(q.clientId) : null) ??
                    t("quotes.noClient")}
                </Text>
                <Text style={s.meta}>
                  {q.number ?? t("quotes.draftNumber")} · {q.title || t("quotes.untitled")} ·{" "}
                  {formatDate(q.issuedOn, language)}
                </Text>
              </View>
              <View style={s.right}>
                <Text style={s.amount}>{formatCents(q.ttcCents, language)}</Text>
                <StatePill state={quoteState(q.status, q.validUntil, today)} />
              </View>
              <ChevronRight size={18} color={c.textFaint} strokeWidth={1.75} />
            </Pressable>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    body: { ...textStyles.body, color: c.onAccentSoft },
    muted: { ...textStyles.body, color: c.textMuted },
    tiles: { flexDirection: "row", gap: space.sm, flexWrap: "wrap" },
    tile: {
      flexGrow: 1,
      flexBasis: 150,
      backgroundColor: c.surface,
      borderRadius: radius.md,
      padding: space.md,
      gap: 4,
      boxShadow: shadow.blockLow,
    },
    tileLabel: { ...textStyles.meta, color: c.textSecondary },
    tileValue: { ...textStyles.h3, fontSize: 24, color: c.text, fontVariant: ["tabular-nums"] },
    meta: { ...textStyles.meta, color: c.textFaint },
    list: { paddingVertical: space.xs, gap: 0 },
    row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.edge },
    name: { ...textStyles.label, color: c.text },
    right: { alignItems: "flex-end", gap: 4 },
    amount: { ...textStyles.body, color: c.text, fontVariant: ["tabular-nums"] },
  });
