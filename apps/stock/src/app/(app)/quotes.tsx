import {
  Badge,
  EmptyState,
  ErrorNotice,
  formatDate,
  Loading,
  Page,
  PageHeader,
  SelectField,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import {
  type AcceptedQuote,
  useAcceptedQuotes,
  useCatalog,
  useConsumeQuote,
  useWarehouses,
} from "@/features/api";
import { language } from "@/i18n";

const IGNORE = "__ignore__";

function QuoteCard({ quote }: { quote: AcceptedQuote }) {
  const { t } = useTranslation();
  const c = useTheme();
  const catalog = useCatalog();
  const warehouses = useWarehouses();
  const consume = useConsumeQuote();
  const [wh, setWh] = useState<string | null>(null);
  const [map, setMap] = useState<Record<number, string>>({});
  const [qty, setQty] = useState<Record<number, string>>({});
  const [done, setDone] = useState<number | null>(null);
  const products = (catalog.data ?? []).filter((p) => !p.archived);
  const guess = (label: string) =>
    products.find(
      (p) => label.toLowerCase().includes(p.name.toLowerCase()) || label.includes(p.sku),
    )?.id;
  const submit = () => {
    const lines = quote.lines
      .map((l) => ({
        product_id: map[l.position] ?? guess(l.label) ?? IGNORE,
        qty: Number((qty[l.position] ?? String(l.quantity)).replace(",", ".")),
      }))
      .filter((l) => l.product_id !== IGNORE && l.qty > 0);
    if (!wh || lines.length === 0) return;
    consume.mutate({ quote: quote.id, warehouse: wh, lines }, { onSuccess: setDone });
  };
  return (
    <Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.sm }}>
        <Text style={[textStyles.label, { color: c.text, flex: 1 }]}>
          {quote.number ?? ""} · {quote.title || quote.client}
        </Text>
        {quote.consumed ? <Badge label={t("quotes.consumed")} tone="ok" /> : null}
      </View>
      <Text style={[textStyles.meta, { color: c.textFaint }]}>
        {quote.client} · {formatDate(quote.issued_on, language)}
      </Text>
      {!quote.consumed && done === null ? (
        <>
          <SelectField
            label={t("movements.warehouse")}
            value={wh}
            onChange={setWh}
            options={(warehouses.data ?? [])
              .filter((w) => !w.archived)
              .map((w) => ({ value: w.id, label: w.name }))}
          />
          {quote.lines.map((l) => (
            <View key={l.position} style={{ gap: space.xs }}>
              <Text style={[textStyles.body, { color: c.text }]}>
                {t("quotes.line")} {l.position} · {l.label} ({l.quantity} {l.unit})
              </Text>
              <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-end" }}>
                <View style={{ flex: 1 }}>
                  <SelectField
                    label={t("movements.product")}
                    value={map[l.position] ?? guess(l.label) ?? IGNORE}
                    onChange={(v) => setMap((m) => ({ ...m, [l.position]: v }))}
                    options={[
                      { value: IGNORE, label: t("quotes.ignore") },
                      ...products.map((p) => ({
                        value: p.id,
                        label: `${p.sku} · ${p.name}`,
                        hint: `${p.qty} ${p.unit}`,
                      })),
                    ]}
                  />
                </View>
                <View style={{ width: 90 }}>
                  <Field
                    label={t("movements.qty")}
                    value={qty[l.position] ?? String(l.quantity)}
                    onChangeText={(v) => setQty((q) => ({ ...q, [l.position]: v }))}
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>
            </View>
          ))}
          <ErrorNotice error={consume.error} appKey="stock" />
          <Button
            label={t("quotes.confirm")}
            disabled={!wh}
            loading={consume.isPending}
            onPress={submit}
          />
        </>
      ) : null}
      {done !== null ? <Notice text={t("quotes.done", { count: done })} /> : null}
    </Card>
  );
}

/** Sortie de stock depuis un devis accepté de Ra Devis (managers). */
export default function Quotes() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const quotes = useAcceptedQuotes(can("manager"));
  return (
    <Page narrow>
      <PageHeader title={t("quotes.title")} subtitle={t("quotes.subtitle")} />
      {!can("manager") ? (
        <EmptyState title={t("kit.needRole", { role: t("kit.roleManager") })} />
      ) : null}
      {quotes.isLoading ? <Loading /> : null}
      <ErrorNotice error={quotes.error} appKey="stock" />
      {quotes.data && quotes.data.length === 0 ? <EmptyState title={t("quotes.empty")} /> : null}
      {(quotes.data ?? []).map((q) => (
        <QuoteCard key={q.id} quote={q} />
      ))}
    </Page>
  );
}
