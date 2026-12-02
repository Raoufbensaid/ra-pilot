import {
  downloadCsv,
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
  toCsv,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { Download } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useCatalog, useMove, useMovements, useWarehouses } from "@/features/api";
import { ScanField } from "@/features/scan";
import { language } from "@/i18n";

type Kind = "in" | "out" | "transfer";

/** Nouveau mouvement (managers) et historique. */
export default function Movements() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const catalog = useCatalog();
  const warehouses = useWarehouses();
  const history = useMovements(null);
  const move = useMove();
  const [kind, setKind] = useState<Kind>("in");
  const [product, setProduct] = useState<string | null>(null);
  const [wh, setWh] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [reason, setReason] = useState("");
  const [ref, setRef] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const whOptions = (warehouses.data ?? [])
    .filter((w) => !w.archived)
    .map((w) => ({ value: w.id, label: w.name }));

  const submit = () => {
    setSaved(false);
    const q = Number(qty.replace(",", "."));
    const unit = cost.trim() ? parseEuros(cost) : null;
    if (!product || !wh || (kind === "transfer" && !to)) return setError(t("kit.required"));
    if (!(q > 0)) return setError(t("errors.invalid_qty"));
    if (cost.trim() && unit === null) return setError(t("kit.invalidAmount"));
    setError(null);
    move.mutate(
      {
        kind,
        product_id: product,
        warehouse_id: wh,
        to_warehouse_id: to ?? "",
        qty: q,
        unit_cost_cents: kind === "in" && unit !== null ? unit : "",
        reason,
        ref,
      },
      {
        onSuccess: () => {
          setSaved(true);
          setQty("");
          setCost("");
          setReason("");
          setRef("");
        },
      },
    );
  };

  const exportCsv = () =>
    void downloadCsv(
      t("movements.csvName"),
      toCsv(
        [
          "Date",
          "Type",
          "Référence",
          "Produit",
          "Entrepôt",
          "Quantité",
          "Coût unitaire",
          "Motif",
          "Pièce",
          "Par",
        ],
        (history.data ?? []).map((m) => [
          m.at.slice(0, 19).replace("T", " "),
          t(`kind.${m.kind}`),
          m.sku,
          m.product,
          m.warehouse,
          m.qty,
          m.unit_cost_cents !== null ? (m.unit_cost_cents / 100).toFixed(2).replace(".", ",") : "",
          m.reason,
          m.ref,
          m.by,
        ]),
      ),
    );

  return (
    <Page>
      <PageHeader
        title={t("movements.title")}
        subtitle={t("movements.subtitle")}
        actions={
          <Button
            variant="secondary"
            label={t("kit.exportCsv")}
            icon={<Download size={16} color={c.text} strokeWidth={1.75} />}
            onPress={exportCsv}
          />
        }
      />
      {can("manager") ? (
        <Section title={t("movements.new")}>
          <Card>
            <ScanField onFound={setProduct} />
            <SelectField<Kind>
              label={t("movements.kind")}
              value={kind}
              onChange={setKind}
              options={(["in", "out", "transfer"] as const).map((k) => ({
                value: k,
                label: t(`kind.${k}`),
              }))}
            />
            <SelectField
              label={t("movements.product")}
              value={product}
              onChange={setProduct}
              options={(catalog.data ?? [])
                .filter((p) => !p.archived)
                .map((p) => ({
                  value: p.id,
                  label: `${p.sku} · ${p.name}`,
                  hint: `${p.qty} ${p.unit}`,
                }))}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              <View style={{ flexGrow: 1, flexBasis: 200 }}>
                <SelectField
                  label={t("movements.warehouse")}
                  value={wh}
                  onChange={setWh}
                  options={whOptions}
                />
              </View>
              {kind === "transfer" ? (
                <View style={{ flexGrow: 1, flexBasis: 200 }}>
                  <SelectField
                    label={t("movements.to")}
                    value={to}
                    onChange={setTo}
                    options={whOptions.filter((w) => w.value !== wh)}
                  />
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Field
                  label={t("movements.qty")}
                  value={qty}
                  onChangeText={setQty}
                  keyboardType="decimal-pad"
                />
              </View>
              {kind === "in" ? (
                <View style={{ flex: 1 }}>
                  <Field
                    label={t("movements.unitCost")}
                    value={cost}
                    onChangeText={setCost}
                    keyboardType="decimal-pad"
                  />
                </View>
              ) : null}
            </View>
            <Field
              label={t("movements.reason")}
              value={reason}
              onChangeText={setReason}
              maxLength={300}
            />
            <Field label={t("movements.ref")} value={ref} onChangeText={setRef} maxLength={120} />
            {error ? <Notice tone="error" text={error} /> : null}
            {saved ? <Notice text={t("movements.saved")} /> : null}
            <ErrorNotice error={move.error} appKey="stock" />
            <Button label={t("movements.save")} onPress={submit} loading={move.isPending} />
          </Card>
        </Section>
      ) : null}
      <Section title={t("movements.history")}>
        {history.isLoading ? <Loading /> : null}
        <ErrorNotice error={history.error} appKey="stock" />
        <ListCard>
          {(history.data ?? []).map((m) => (
            <ListRow
              key={m.id}
              title={`${t(`kind.${m.kind}`)} · ${m.sku} · ${m.product}`}
              meta={[new Date(m.at).toLocaleString(language), m.warehouse, m.reason, m.ref, m.by]
                .filter(Boolean)
                .join(" · ")}
              right={
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={[textStyles.label, { color: m.qty < 0 ? c.danger : c.okInk }]}>
                    {m.qty > 0 ? "+" : ""}
                    {Number(m.qty).toLocaleString(language)}
                  </Text>
                  {m.unit_cost_cents !== null ? (
                    <Text style={[textStyles.meta, { color: c.textFaint }]}>
                      {formatCents(m.unit_cost_cents, language)}
                    </Text>
                  ) : null}
                </View>
              }
            />
          ))}
        </ListCard>
      </Section>
    </Page>
  );
}
