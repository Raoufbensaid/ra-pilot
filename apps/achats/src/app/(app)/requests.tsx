import {
  Badge,
  Chips,
  DateField,
  EmptyState,
  ErrorNotice,
  formatCents,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  parseEuros,
  Section,
  SelectField,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import {
  type ReqStatus,
  useFromQuote,
  useProducts,
  useQuotes,
  useRequests,
  useSaveRequest,
} from "@/features/api";
import { language } from "@/i18n";

export const REQ_TONE: Record<ReqStatus, "neutral" | "warning" | "ok" | "danger" | "accent"> = {
  draft: "neutral",
  submitted: "warning",
  approved: "accent",
  rejected: "danger",
  ordered: "ok",
  cancelled: "neutral",
};
const NONE = "__none__";
type Line = { key: number; label: string; qty: string; unit: string; product: string };
let nextKey = 1;

function NewRequest() {
  const { t } = useTranslation();
  const c = useTheme();
  const products = useProducts();
  const save = useSaveRequest();
  const quotes = useQuotes();
  const fromQuote = useFromQuote();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [neededBy, setNeededBy] = useState("");
  const [justification, setJustification] = useState("");
  const [lines, setLines] = useState<Line[]>([
    { key: 0, label: "", qty: "1", unit: "", product: NONE },
  ]);
  const [error, setError] = useState<string | null>(null);
  const setLine = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const total = lines.reduce(
    (a, l) => a + (Number(l.qty.replace(",", ".")) || 0) * (parseEuros(l.unit) ?? 0),
    0,
  );

  const submit = () => {
    const out = [];
    for (const l of lines) {
      const qty = Number(l.qty.replace(",", "."));
      const unit = l.unit.trim() ? parseEuros(l.unit) : 0;
      if (!l.label.trim() || !(qty > 0) || unit === null)
        return setError(t("errors.invalid_request"));
      out.push({
        label: l.label,
        qty,
        unit_cents: unit,
        product_id: l.product === NONE ? "" : l.product,
      });
    }
    if (!title.trim()) return setError(t("kit.required"));
    setError(null);
    save.mutate(
      { id: null, data: { title, category, needed_by: neededBy, justification, lines: out } },
      { onSuccess: (id) => router.navigate(`/request/${id}` as never) },
    );
  };

  return (
    <Section title={t("requests.new")}>
      <Card>
        <Field
          label={t("requests.titleField")}
          value={title}
          onChangeText={setTitle}
          maxLength={200}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          <View style={{ flexGrow: 1, flexBasis: 200 }}>
            <Field
              label={t("requests.category")}
              value={category}
              onChangeText={setCategory}
              maxLength={80}
            />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 200 }}>
            <DateField label={t("requests.neededBy")} value={neededBy} onChange={setNeededBy} />
          </View>
        </View>
        <Field
          label={t("requests.justification")}
          value={justification}
          onChangeText={setJustification}
          multiline
          maxLength={2000}
        />
        <Text style={[textStyles.kicker, { color: c.textSecondary }]}>{t("requests.lines")}</Text>
        {lines.map((l, i) => (
          <View
            key={l.key}
            style={{
              gap: space.xs,
              paddingBottom: space.sm,
              borderBottomWidth: 1,
              borderBottomColor: c.border,
            }}
          >
            <SelectField
              label={t("requests.product")}
              value={l.product}
              onChange={(v) => {
                const p = products.data?.find((x) => x.id === v);
                setLine(i, {
                  product: v,
                  label: p ? `${p.sku} · ${p.name}` : l.label,
                  unit: p ? (p.cost_cents / 100).toFixed(2).replace(".", ",") : l.unit,
                });
              }}
              options={[
                { value: NONE, label: t("requests.noProduct") },
                ...(products.data ?? [])
                  .filter((p) => !p.archived)
                  .map((p) => ({ value: p.id, label: `${p.sku} · ${p.name}` })),
              ]}
            />
            <Field
              label={t("requests.label")}
              value={l.label}
              onChangeText={(v) => setLine(i, { label: v })}
              maxLength={300}
            />
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ width: 100 }}>
                <Field
                  label={t("requests.qty")}
                  value={l.qty}
                  onChangeText={(v) => setLine(i, { qty: v })}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label={t("requests.unit")}
                  value={l.unit}
                  onChangeText={(v) => setLine(i, { unit: v })}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
          </View>
        ))}
        <Button
          variant="ghost"
          label={t("requests.addLine")}
          onPress={() =>
            setLines((ls) => [
              ...ls,
              { key: nextKey++, label: "", qty: "1", unit: "", product: NONE },
            ])
          }
        />
        <Text style={[textStyles.label, { color: c.text }]}>
          {t("requests.estimated", { amount: formatCents(Math.round(total), language) })}
        </Text>
        {error ? <Notice tone="error" text={error} /> : null}
        <ErrorNotice error={save.error ?? fromQuote.error} appKey="achats" />
        <Button label={t("requests.save")} onPress={submit} loading={save.isPending} />
        {(quotes.data ?? []).length ? (
          <SelectField
            label={t("requests.fromQuote")}
            value={null}
            onChange={(q) =>
              fromQuote.mutate(q, { onSuccess: (id) => router.navigate(`/request/${id}` as never) })
            }
            options={(quotes.data ?? []).map((q) => ({
              value: q.id,
              label: `${q.number ?? ""} · ${q.title || q.client}`,
            }))}
          />
        ) : null}
      </Card>
    </Section>
  );
}

/** Demandes d'achat : les miennes, ou toutes pour un manager. */
export default function Requests() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const [scope, setScope] = useState<"mine" | "all">(can("manager") ? "all" : "mine");
  const list = useRequests(scope);
  const [adding, setAdding] = useState(false);
  return (
    <Page narrow>
      <PageHeader
        title={t("requests.title")}
        subtitle={t("requests.subtitle")}
        actions={
          <Button
            label={adding ? t("kit.close") : t("requests.new")}
            onPress={() => setAdding(!adding)}
          />
        }
      />
      {adding ? <NewRequest /> : null}
      {can("manager") ? (
        <Chips
          value={scope}
          onChange={setScope}
          options={[
            { value: "all", label: t("requests.all") },
            { value: "mine", label: t("requests.mine") },
          ]}
        />
      ) : null}
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error} appKey="achats" />
      {list.data && list.data.length === 0 ? <EmptyState title={t("requests.empty")} /> : null}
      {(list.data ?? []).length ? (
        <ListCard>
          {(list.data ?? []).map((r) => (
            <ListRow
              key={r.id}
              title={r.title}
              meta={[
                r.mine ? "" : r.requester_label,
                r.category,
                t("requests.estimated", { amount: formatCents(r.estimated_cents, language) }),
                r.source,
              ]
                .filter(Boolean)
                .join(" · ")}
              right={<Badge label={t(`reqStatus.${r.status}`)} tone={REQ_TONE[r.status]} />}
              onPress={() => router.navigate(`/request/${r.id}` as never)}
            />
          ))}
        </ListCard>
      ) : null}
    </Page>
  );
}
