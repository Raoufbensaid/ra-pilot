import {
  CATEGORIES,
  type Category,
  extractReceipt,
  MILEAGE_RATES,
  mileageCents,
} from "@ra/expense-core";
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
  useOrg,
} from "@ra/kit";
import { Button, Card, confirm, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Paperclip, Pencil, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Image, Modal, Platform, Pressable, View } from "react-native";
import {
  type Item,
  type Report,
  receiptUrl,
  useDecide,
  useDeleteItem,
  useDeleteReport,
  useMarkPaid,
  useReport,
  useSaveItem,
  useSettings,
  useSubmit,
  useUploadReceipt,
} from "@/features/api";
import { useOcr } from "@/features/ocr";
import { ReceiptPicker } from "@/features/receipt-picker";
import { language } from "@/i18n";
import { STATUS_TONE } from "../index";

const money = (cents: number) =>
  cents ? (cents / 100).toFixed(2).replace(".", language === "fr" ? "," : ".") : "";

function ItemForm({ report, item, onDone }: { report: Report; item?: Item; onDone?: () => void }) {
  const { t } = useTranslation();
  const c = useTheme();
  const settings = useSettings();
  const save = useSaveItem();
  const upload = useUploadReceipt();
  const ocr = useOcr();
  const [day, setDay] = useState(item?.day ?? todayIso());
  const [category, setCategory] = useState<Category>(item?.category ?? "meal");
  const [merchant, setMerchant] = useState(item?.merchant ?? "");
  const [amount, setAmount] = useState(item ? money(item.amount_cents) : "");
  const [vat, setVat] = useState(item ? money(item.vat_cents) : "");
  const [km, setKm] = useState(item?.km ? String(item.km) : "");
  const [cv, setCv] = useState(item?.cv ? String(item.cv) : "5");
  const [note, setNote] = useState(item?.note ?? "");
  const [receipt, setReceipt] = useState<string | null>(item?.receipt_path ?? null);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rates = settings.data?.mileage_rates ?? MILEAGE_RATES;
  const mileage = category === "mileage";
  const cents = (v: string) => (v.trim() ? parseEuros(v) : 0);

  const submit = () => {
    if (!isIsoDate(day)) return setError(t("kit.invalidDate"));
    const a = mileage ? 0 : cents(amount);
    if (!mileage && (a === null || amount.trim() === "")) return setError(t("kit.invalidAmount"));
    if (mileage && !(Number(km.replace(",", ".")) > 0)) return setError(t("kit.invalidNumber"));
    setError(null);
    save.mutate(
      {
        report: report.id,
        id: item?.id ?? null,
        data: {
          day,
          category,
          merchant,
          amount_cents: a ?? 0,
          vat_cents: cents(vat) ?? 0,
          km: mileage ? Number(km.replace(",", ".")) : null,
          cv: mileage ? Number(cv) : null,
          receipt_path: receipt,
          note,
        },
      },
      {
        onSuccess: () => {
          setMerchant("");
          setAmount("");
          setVat("");
          setKm("");
          setNote("");
          setReceipt(null);
          setInfo(null);
          onDone?.();
        },
      },
    );
  };

  return (
    <Section title={item ? t("report.edit") : t("report.add")}>
      <Card>
        {ocr.element}
        {!mileage ? (
          <ReceiptPicker
            label={t("report.receipt")}
            onPick={(file) => {
              setInfo(null);
              upload.mutate(file, {
                onSuccess: (path) => {
                  setReceipt(path);
                  setInfo(t("report.attached"));
                },
              });
              if (file.dataUrl) {
                setInfo(t("report.reading"));
                ocr
                  .recognize(file.dataUrl)
                  .then((text) => {
                    if (__DEV__) console.log("[ocr]", text);
                    const g = extractReceipt(text);
                    if (g.amountCents === null && !g.date) return setInfo(t("report.unreadable"));
                    if (g.amountCents !== null)
                      setAmount(
                        (g.amountCents / 100)
                          .toFixed(2)
                          .replace(".", language === "fr" ? "," : "."),
                      );
                    if (g.vatCents !== null)
                      setVat(
                        (g.vatCents / 100).toFixed(2).replace(".", language === "fr" ? "," : "."),
                      );
                    if (g.date) setDay(g.date);
                    if (g.merchant) setMerchant(g.merchant);
                    if (g.category !== "other") setCategory(g.category);
                    setInfo(t("report.read"));
                  })
                  .catch(() => setInfo(t("report.unreadable")));
              }
            }}
          />
        ) : null}
        {upload.isPending ? <Loading /> : null}
        {info ? <Notice text={info} /> : null}
        <ErrorNotice error={upload.error} appKey="expense" />
        <SelectField<Category>
          label={t("report.category")}
          value={category}
          onChange={setCategory}
          options={CATEGORIES.map((k) => ({ value: k, label: t(`category.${k}`) }))}
        />
        <DateField label={t("report.day")} value={day} onChange={setDay} />
        {mileage ? (
          <>
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Field
                  label={t("report.km")}
                  value={km}
                  onChangeText={setKm}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label={t("report.cv")}
                  value={cv}
                  onChangeText={setCv}
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <Text style={[textStyles.meta, { color: c.textSecondary }]}>
              {t("report.mileageHint")}{" "}
              {formatCents(
                mileageCents(Number(km.replace(",", ".")) || 0, Number(cv) || 5, rates),
                language,
              )}
            </Text>
          </>
        ) : (
          <>
            <Field
              label={t("report.merchant")}
              value={merchant}
              onChangeText={setMerchant}
              maxLength={120}
            />
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Field
                  label={t("report.amount")}
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label={t("report.vat")}
                  value={vat}
                  onChangeText={setVat}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
          </>
        )}
        <Field label={t("report.note")} value={note} onChangeText={setNote} maxLength={500} />
        {error ? <Notice tone="error" text={error} /> : null}
        <ErrorNotice error={save.error} appKey="expense" />
        <Button
          label={t("report.save")}
          onPress={submit}
          loading={save.isPending}
          disabled={upload.isPending}
        />
        {onDone ? <Button variant="ghost" label={t("kit.cancel")} onPress={onDone} /> : null}
      </Card>
    </Section>
  );
}

/** Une note de frais : dépenses, justificatifs, envoi, validation, remboursement. */
export default function ReportScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const { id } = useLocalSearchParams<{ id: string }>();
  const report = useReport(String(id));
  const delItem = useDeleteItem();
  const delReport = useDeleteReport();
  const submit = useSubmit();
  const decide = useDecide();
  const pay = useMarkPaid();
  const [comment, setComment] = useState("");
  const [editing, setEditing] = useState<Item | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const r = report.data;
  const editable = r?.mine && (r.status === "draft" || r.status === "rejected");

  const open = async (path: string) => {
    const url = await receiptUrl(path);
    if (!url) return;
    if (Platform.OS === "web") window.open(url, "_blank", "noopener");
    else if (/\.(jpe?g|png|webp)$/i.test(path)) setViewing(url);
    else void WebBrowser.openBrowserAsync(url);
  };

  return (
    <Page narrow>
      <Button
        variant="ghost"
        label={t("report.back")}
        onPress={() => router.navigate((r?.mine ? "/" : "/approvals") as never)}
      />
      {report.isLoading ? <Loading /> : null}
      <ErrorNotice error={report.error} appKey="expense" />
      {r ? (
        <>
          <PageHeader
            title={r.title}
            subtitle={r.mine ? undefined : r.user_label}
            actions={<Badge label={t(`status.${r.status}`)} tone={STATUS_TONE[r.status]} />}
          />
          {r.comment ? (
            <Notice
              tone={r.status === "rejected" ? "error" : "info"}
              text={t("report.managerComment", { comment: r.comment })}
            />
          ) : null}
          <Section
            title={`${t("report.items")} · ${t("report.total")} ${formatCents(r.total_cents, language)}`}
          >
            {r.items.length === 0 ? (
              <Text style={[textStyles.body, { color: c.textMuted }]}>{t("report.noItems")}</Text>
            ) : (
              <ListCard>
                {r.items.map((i) => (
                  <ListRow
                    key={i.id}
                    title={`${t(`category.${i.category}`)}${i.merchant ? ` · ${i.merchant}` : ""}`}
                    meta={[
                      formatDate(i.day, language),
                      i.km ? `${i.km} km · ${i.cv} CV` : "",
                      i.over_cap ? t("report.overCap") : "",
                      !i.receipt_path && i.category !== "mileage" ? t("report.noReceipt") : "",
                      i.note,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    right={
                      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                        <Text
                          style={[textStyles.label, { color: i.over_cap ? c.warning : c.text }]}
                        >
                          {formatCents(i.amount_cents, language)}
                        </Text>
                        {i.receipt_path ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t("report.view")}
                            hitSlop={8}
                            onPress={() => void open(i.receipt_path as string)}
                          >
                            <Paperclip size={18} color={c.text} strokeWidth={1.75} />
                          </Pressable>
                        ) : null}
                        {editable ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t("report.edit")}
                            hitSlop={8}
                            onPress={() => setEditing(i)}
                          >
                            <Pencil size={18} color={c.text} strokeWidth={1.75} />
                          </Pressable>
                        ) : null}
                        {editable ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t("kit.delete")}
                            hitSlop={8}
                            onPress={() =>
                              confirm(
                                t("kit.deleteConfirm"),
                                t("kit.delete"),
                                t("kit.cancel"),
                                () => delItem.mutate(i.id),
                              )
                            }
                          >
                            <Trash2 size={18} color={c.danger} strokeWidth={1.75} />
                          </Pressable>
                        ) : null}
                      </View>
                    }
                  />
                ))}
              </ListCard>
            )}
          </Section>
          {editable ? (
            <ItemForm
              key={editing?.id ?? "new"}
              report={r}
              item={editing ?? undefined}
              onDone={editing ? () => setEditing(null) : undefined}
            />
          ) : null}
          <Modal
            visible={viewing !== null}
            animationType="fade"
            onRequestClose={() => setViewing(null)}
          >
            <View style={{ flex: 1, backgroundColor: "#000000", padding: space.md, gap: space.md }}>
              {viewing ? (
                <Image
                  source={{ uri: viewing }}
                  resizeMode="contain"
                  accessibilityLabel={t("report.view")}
                  style={{ flex: 1, marginTop: space.xl }}
                />
              ) : null}
              <Button variant="secondary" label={t("kit.close")} onPress={() => setViewing(null)} />
            </View>
          </Modal>
          <ErrorNotice
            error={submit.error ?? decide.error ?? pay.error ?? delItem.error ?? delReport.error}
            appKey="expense"
          />
          {editable ? (
            <View style={{ gap: space.sm }}>
              <Button
                label={t("report.submit")}
                loading={submit.isPending}
                onPress={() => submit.mutate(r.id)}
              />
              <Button
                variant="danger"
                label={t("report.delete")}
                onPress={() =>
                  confirm(t("kit.deleteConfirm"), t("kit.delete"), t("kit.cancel"), () =>
                    delReport.mutate(r.id, { onSuccess: () => router.navigate("/" as never) }),
                  )
                }
              />
            </View>
          ) : null}
          {!r.mine && r.status === "submitted" && can("manager") ? (
            <Card>
              <Field
                label={t("report.comment")}
                value={comment}
                onChangeText={setComment}
                maxLength={1000}
              />
              <View style={{ flexDirection: "row", gap: space.sm }}>
                <Button
                  label={t("report.approve")}
                  loading={decide.isPending}
                  onPress={() => decide.mutate({ id: r.id, approve: true, comment })}
                />
                <Button
                  variant="secondary"
                  label={t("report.reject")}
                  disabled={decide.isPending}
                  onPress={() => decide.mutate({ id: r.id, approve: false, comment })}
                />
              </View>
            </Card>
          ) : null}
          {r.status === "approved" && can("admin") ? (
            <Button
              label={t("report.pay")}
              loading={pay.isPending}
              onPress={() => pay.mutate(r.id)}
            />
          ) : null}
        </>
      ) : null}
    </Page>
  );
}
