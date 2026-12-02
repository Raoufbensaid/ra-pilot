import {
  Badge,
  DateField,
  ErrorNotice,
  formatCents,
  formatDate,
  isIsoDate,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  parseEuros,
  Section,
  SelectField,
  todayIso,
} from "@ra/kit";
import {
  Button,
  Card,
  confirm,
  Field,
  Notice,
  space,
  TextInput,
  textStyles,
  useTheme,
} from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import {
  useOrder,
  useOrderStatus,
  useReceive,
  useSaveInvoice,
  useWarehouses,
} from "@/features/api";
import { language } from "@/i18n";
import { ORDER_TONE } from "../orders";

/** Un bon de commande : envoi, réception dans Ra Stock, facture. */
export default function OrderScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useOrder(String(id));
  const status = useOrderStatus();
  const receive = useReceive();
  const invoice = useSaveInvoice();
  const warehouses = useWarehouses();
  const [wh, setWh] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<number, string>>({});
  const [num, setNum] = useState("");
  const [date, setDate] = useState(todayIso());
  const [due, setDue] = useState("");
  const [ht, setHt] = useState("");
  const [vat, setVat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const o = order.data;
  const money = (v: number) => formatCents(v, language);

  return (
    <Page narrow>
      <Button
        variant="ghost"
        label={t("orders.back")}
        onPress={() => router.navigate("/orders" as never)}
      />
      {order.isLoading ? <Loading /> : null}
      <ErrorNotice
        error={order.error ?? status.error ?? receive.error ?? invoice.error}
        appKey="achats"
      />
      {o ? (
        <>
          <PageHeader
            title={`${o.number} · ${o.supplier.name}`}
            subtitle={[
              money(o.total_cents),
              o.expected_on
                ? t("orders.expected", { date: formatDate(o.expected_on, language) })
                : "",
              t("orders.receivedValue", { amount: money(o.received_cents) }),
            ]
              .filter(Boolean)
              .join(" · ")}
            actions={<Badge label={t(`orderStatus.${o.status}`)} tone={ORDER_TONE[o.status]} />}
          />
          <ListCard>
            {o.lines.map((l) => (
              <ListRow
                key={l.position}
                title={l.label}
                meta={`${l.qty} × ${money(l.unit_cents)} · ${t("orders.received", { received: l.received_qty, qty: l.qty })}`}
                right={
                  (o.status === "sent" || o.status === "partial") && l.received_qty < l.qty ? (
                    <View style={{ width: 80 }}>
                      <TextInput
                        value={qty[l.position] ?? ""}
                        onChangeText={(v) => setQty((q) => ({ ...q, [l.position]: v }))}
                        keyboardType="decimal-pad"
                        placeholder={String(l.qty - l.received_qty)}
                        accessibilityLabel={`${t("orders.receive")} ${l.label}`}
                        style={[
                          textStyles.body,
                          {
                            color: c.text,
                            borderWidth: 1,
                            borderColor: c.edge,
                            borderRadius: 8,
                            padding: 8,
                            textAlign: "right",
                          },
                        ]}
                      />
                    </View>
                  ) : undefined
                }
              />
            ))}
          </ListCard>
          {o.status === "draft" ? (
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <Button
                label={t("orders.send")}
                loading={status.isPending}
                onPress={() => status.mutate({ id: o.id, status: "sent" })}
              />
              <Button
                variant="ghost"
                label={t("orders.cancel")}
                onPress={() =>
                  confirm(t("orders.cancel"), t("kit.confirm"), t("kit.cancel"), () =>
                    status.mutate({ id: o.id, status: "cancelled" }),
                  )
                }
              />
            </View>
          ) : null}
          {o.status === "sent" || o.status === "partial" ? (
            <Section title={t("orders.receive")}>
              <Card>
                <SelectField
                  label={t("orders.warehouse")}
                  value={wh}
                  onChange={setWh}
                  options={(warehouses.data ?? [])
                    .filter((w) => !w.archived)
                    .map((w) => ({ value: w.id, label: w.name }))}
                />
                <Button
                  label={t("orders.confirmReceive")}
                  loading={receive.isPending}
                  disabled={!wh}
                  onPress={() => {
                    const lines = o.lines
                      .map((l) => ({
                        position: l.position,
                        qty: Number((qty[l.position] ?? "").replace(",", ".")),
                      }))
                      .filter((l) => l.qty > 0);
                    if (wh && lines.length)
                      receive.mutate(
                        { order: o.id, warehouse: wh, lines },
                        { onSuccess: () => setQty({}) },
                      );
                  }}
                />
              </Card>
            </Section>
          ) : null}
          <Section title={t("orders.invoice")}>
            {o.invoices.length ? (
              <ListCard>
                {o.invoices.map((i) => (
                  <ListRow
                    key={i.id}
                    title={`${i.number} · ${formatDate(i.invoice_date, language)}`}
                    meta={money(i.amount_ht_cents)}
                    right={
                      <Badge
                        label={t(`invStatus.${i.status}`)}
                        tone={
                          i.status === "mismatch"
                            ? "danger"
                            : i.status === "paid"
                              ? "ok"
                              : "neutral"
                        }
                      />
                    }
                  />
                ))}
              </ListCard>
            ) : null}
            {o.status !== "draft" && o.status !== "cancelled" ? (
              <Card>
                <Field
                  label={t("orders.number")}
                  value={num}
                  onChangeText={setNum}
                  maxLength={60}
                />
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                  <View style={{ flexGrow: 1, flexBasis: 180 }}>
                    <DateField label={t("orders.date")} value={date} onChange={setDate} />
                  </View>
                  <View style={{ flexGrow: 1, flexBasis: 180 }}>
                    <DateField label={t("orders.due")} value={due} onChange={setDue} />
                  </View>
                </View>
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label={t("orders.ht")}
                      value={ht}
                      onChangeText={setHt}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field
                      label={t("orders.vat")}
                      value={vat}
                      onChangeText={setVat}
                      keyboardType="decimal-pad"
                    />
                  </View>
                </View>
                {error ? <Notice tone="error" text={error} /> : null}
                <Button
                  variant="secondary"
                  label={t("orders.invoice")}
                  loading={invoice.isPending}
                  onPress={() => {
                    const h = parseEuros(ht);
                    const v = vat.trim() ? parseEuros(vat) : 0;
                    if (
                      !num.trim() ||
                      h === null ||
                      v === null ||
                      !isIsoDate(date) ||
                      (due && !isIsoDate(due))
                    )
                      return setError(t("errors.invalid_invoice"));
                    setError(null);
                    invoice.mutate(
                      {
                        supplier_id: o.supplier_id,
                        order_id: o.id,
                        number: num,
                        invoice_date: date,
                        due_date: due,
                        amount_ht_cents: h,
                        vat_cents: v,
                      },
                      {
                        onSuccess: () => {
                          setNum("");
                          setHt("");
                          setVat("");
                        },
                      },
                    );
                  }}
                />
              </Card>
            ) : null}
          </Section>
        </>
      ) : null}
    </Page>
  );
}
