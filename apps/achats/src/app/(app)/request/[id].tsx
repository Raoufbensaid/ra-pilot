import {
  Badge,
  ErrorNotice,
  formatCents,
  formatDate,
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
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import {
  useCancelRequest,
  useChooseOffer,
  useCreateOrder,
  useDecideRequest,
  useRequest,
  useSaveOffer,
  useSubmitRequest,
  useSuppliers,
} from "@/features/api";
import { language } from "@/i18n";
import { REQ_TONE } from "../requests";

/** Une demande d'achat : lignes, validation, offres comparées, commande. */
export default function RequestScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const { id } = useLocalSearchParams<{ id: string }>();
  const req = useRequest(String(id));
  const suppliers = useSuppliers();
  const submit = useSubmitRequest();
  const decide = useDecideRequest();
  const cancel = useCancelRequest();
  const saveOffer = useSaveOffer();
  const choose = useChooseOffer();
  const order = useCreateOrder();
  const [comment, setComment] = useState("");
  const [supplier, setSupplier] = useState<string | null>(null);
  const [total, setTotal] = useState("");
  const [delay, setDelay] = useState("7");
  const [error, setError] = useState<string | null>(null);
  const r = req.data;
  const money = (v: number) => formatCents(v, language);
  const chosen = r?.offers.find((o) => o.chosen);

  return (
    <Page narrow>
      <Button
        variant="ghost"
        label={t("requests.back")}
        onPress={() => router.navigate("/requests" as never)}
      />
      {req.isLoading ? <Loading /> : null}
      <ErrorNotice
        error={
          req.error ??
          submit.error ??
          decide.error ??
          cancel.error ??
          saveOffer.error ??
          choose.error ??
          order.error
        }
        appKey="achats"
      />
      {r ? (
        <>
          <PageHeader
            title={r.title}
            subtitle={[
              r.requester_label,
              r.category,
              r.needed_by ? formatDate(r.needed_by, language) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            actions={<Badge label={t(`reqStatus.${r.status}`)} tone={REQ_TONE[r.status]} />}
          />
          {r.justification ? (
            <Text style={[textStyles.body, { color: c.textSecondary }]}>{r.justification}</Text>
          ) : null}
          {r.comment ? (
            <Notice tone={r.status === "rejected" ? "error" : "info"} text={r.comment} />
          ) : null}
          <ListCard>
            {r.lines.map((l) => (
              <ListRow
                key={l.position}
                title={l.label}
                meta={`${l.qty} × ${money(l.unit_cents)}`}
                right={
                  <Text style={[textStyles.label, { color: c.text }]}>
                    {money(Math.round(l.qty * l.unit_cents))}
                  </Text>
                }
              />
            ))}
          </ListCard>
          <Text style={[textStyles.label, { color: c.text }]}>
            {t("requests.estimated", { amount: money(r.estimated_cents) })}
          </Text>
          <Text style={[textStyles.meta, { color: c.textFaint }]}>
            {t("requests.threshold", { amount: money(r.threshold_cents) })}
          </Text>

          {r.mine && (r.status === "draft" || r.status === "rejected") ? (
            <Button
              label={t("requests.submit")}
              loading={submit.isPending}
              onPress={() => submit.mutate(r.id)}
            />
          ) : null}
          {!r.mine && r.status === "submitted" && can("manager") ? (
            <Card>
              <Field
                label={t("requests.comment")}
                value={comment}
                onChangeText={setComment}
                maxLength={1000}
              />
              <View style={{ flexDirection: "row", gap: space.sm }}>
                <Button
                  label={t("requests.approve")}
                  loading={decide.isPending}
                  onPress={() => decide.mutate({ id: r.id, approve: true, comment })}
                />
                <Button
                  variant="secondary"
                  label={t("requests.reject")}
                  disabled={decide.isPending}
                  onPress={() => decide.mutate({ id: r.id, approve: false, comment })}
                />
              </View>
            </Card>
          ) : null}

          {can("manager") && (r.status === "submitted" || r.status === "approved") ? (
            <Section title={t("requests.offers")}>
              {r.offers.length ? (
                <ListCard>
                  {r.offers.map((o) => (
                    <ListRow
                      key={o.id}
                      title={o.supplier_name}
                      meta={`${o.delay_days} j${o.note ? ` · ${o.note}` : ""}`}
                      right={
                        <View style={{ alignItems: "flex-end", gap: 4 }}>
                          <Text style={[textStyles.label, { color: c.text }]}>
                            {money(o.total_cents)}
                          </Text>
                          {o.chosen ? (
                            <Badge label={t("requests.chosen")} tone="ok" />
                          ) : (
                            <Button
                              variant="ghost"
                              label={t("requests.choose")}
                              onPress={() => choose.mutate(o.id)}
                            />
                          )}
                        </View>
                      }
                    />
                  ))}
                </ListCard>
              ) : null}
              <Card>
                <SelectField
                  label={t("requests.supplier")}
                  value={supplier}
                  onChange={setSupplier}
                  options={(suppliers.data ?? [])
                    .filter((s) => !s.archived_at)
                    .map((s) => ({ value: s.id, label: s.name }))}
                />
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label={t("requests.total")}
                      value={total}
                      onChangeText={setTotal}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={{ width: 120 }}>
                    <Field
                      label={t("requests.delay")}
                      value={delay}
                      onChangeText={setDelay}
                      keyboardType="number-pad"
                    />
                  </View>
                </View>
                {error ? <Notice tone="error" text={error} /> : null}
                <Button
                  variant="secondary"
                  label={t("requests.addOffer")}
                  loading={saveOffer.isPending}
                  onPress={() => {
                    const cents = parseEuros(total);
                    if (!supplier || cents === null) return setError(t("errors.invalid_offer"));
                    setError(null);
                    saveOffer.mutate(
                      {
                        request: r.id,
                        supplier,
                        total: cents,
                        delay: Number(delay) || 0,
                        note: "",
                      },
                      { onSuccess: () => setTotal("") },
                    );
                  }}
                />
              </Card>
            </Section>
          ) : null}

          {can("manager") && r.status === "approved" ? (
            <Button
              label={t("requests.order")}
              loading={order.isPending}
              disabled={!chosen && !supplier}
              onPress={() =>
                order.mutate(
                  { supplier_id: chosen?.supplier_id ?? supplier, request_id: r.id },
                  { onSuccess: (oid) => router.navigate(`/order/${oid}` as never) },
                )
              }
            />
          ) : null}
          {(r.mine || can("manager")) && !["ordered", "cancelled"].includes(r.status) ? (
            <Button
              variant="ghost"
              label={t("requests.cancel")}
              onPress={() => cancel.mutate(r.id)}
            />
          ) : null}
        </>
      ) : null}
    </Page>
  );
}
