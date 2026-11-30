/** Éditeur d'un brouillon : client, objet, dates, lignes et totaux en direct. */
import {
  type DraftError,
  formatLineDate,
  formatRate,
  lineTotal,
  parseLineDate,
  type QuoteLine,
  quoteTotals,
  VAT_RATES,
  validateDraft,
} from "@ra/devis-core";
import {
  Button,
  Card,
  DatePicker,
  Field,
  Notice,
  type Palette,
  radius,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { CalendarDays, Plus, Trash2 } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useClients, useCompany, useQuote, useSaveQuote } from "@/features/api";
import { ClientForm } from "@/features/client-form";
import { Heading, Screen } from "@/features/ui";
import { UnitSelect } from "@/features/unit-select";
import { language } from "@/i18n";
import {
  centsToInput,
  formatCents,
  formatDate,
  parseEuros,
  parseQuantity,
  todayIso,
} from "@/lib/format";

/** Une ligne telle qu'elle est saisie (textes), avant conversion. */
interface LineInput {
  key: number;
  label: string;
  quantity: string;
  unit: string;
  price: string;
  vatRate: number;
  /** Date tapée (« 30/11/2026 ») ou choisie au calendrier ; vide : pas de date. */
  date: string;
}

let nextKey = 1;
function emptyLine(vatRate: number): LineInput {
  return { key: nextKey++, label: "", quantity: "1", unit: "", price: "", vatRate, date: "" };
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Saisie → ligne de devis ; les valeurs illisibles deviennent invalides (validées ensuite). */
function toLine(l: LineInput): QuoteLine {
  return {
    label: l.label,
    quantity: parseQuantity(l.quantity) ?? 0,
    unit: l.unit.trim(),
    unitPriceCents: parseEuros(l.price) ?? -1,
    vatRate: l.vatRate,
    // Date illisible : marquée invalide, refusée ensuite par validateDraft.
    date: (() => {
      const d = parseLineDate(l.date);
      return d.ok ? d.iso : "invalid";
    })(),
  };
}

export default function QuoteEditor() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useQuote(id);
  const company = useCompany();
  const clients = useClients();
  const save = useSaveQuote();
  const vatApplicable = company.data?.vatApplicable ?? false;
  const defaultRate = vatApplicable ? 2000 : 0;

  const today = todayIso();
  const [clientId, setClientId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [issuedOn, setIssuedOn] = useState(today);
  const [validUntil, setValidUntil] = useState(addDays(today, 30));
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineInput[]>(() => [emptyLine(0)]);
  const [addingClient, setAddingClient] = useState(false);
  const [picking, setPicking] = useState<"issued" | "valid" | null>(null);
  const [pickingLine, setPickingLine] = useState<number | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  // Brouillon existant : on recharge ses valeurs une fois.
  useEffect(() => {
    if (!id || loaded || !existing.data) return;
    const q = existing.data;
    if (q.status !== "draft") {
      router.replace(`/quote/${q.id}`);
      return;
    }
    setClientId(q.clientId);
    setTitle(q.title);
    setIssuedOn(q.issuedOn);
    setValidUntil(q.validUntil);
    setNotes(q.notes);
    setLines(
      q.lines.length > 0
        ? q.lines.map((l) => ({
            key: nextKey++,
            label: l.label,
            quantity: String(l.quantity).replace(".", language === "fr" ? "," : "."),
            unit: l.unit,
            price: centsToInput(l.unitPriceCents, language),
            vatRate: l.vatRate,
            date: l.date ? formatLineDate(l.date) : "",
          }))
        : [emptyLine(defaultRate)],
    );
    setLoaded(true);
  }, [id, loaded, existing.data, defaultRate]);

  // Nouveau devis : validité et taux par défaut de l'entreprise.
  useEffect(() => {
    if (id || !company.data) return;
    setValidUntil(addDays(issuedOn, company.data.validityDays));
    setLines((ls) =>
      ls.map((l) => (l.label === "" && l.price === "" ? { ...l, vatRate: defaultRate } : l)),
    );
  }, [id, company.data, issuedOn, defaultRate]);

  const parsed = useMemo(() => lines.map(toLine), [lines]);
  const totals = quoteTotals(
    parsed.map((l) => ({ ...l, unitPriceCents: Math.max(0, l.unitPriceCents) })),
    vatApplicable,
  );

  const update = (key: number, patch: Partial<LineInput>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const submit = () => {
    const found: string[] = validateDraft({ clientId, lines: parsed }).map(
      (e: DraftError) => `editor.errors.${e}`,
    );
    if (validUntil < issuedOn) found.push("editor.errors.dates_invalid");
    setErrors(found);
    if (found.length > 0) return;
    save.mutate(
      { id, clientId, title, issuedOn, validUntil, notes, lines: parsed },
      {
        onSuccess: (savedId) => router.replace(`/quote/${savedId}`),
        onError: () => setErrors(["editor.errors.save"]),
      },
    );
  };

  if (id && !loaded) {
    return (
      <Screen>
        <ActivityIndicator color={c.accent} />
      </Screen>
    );
  }

  const datesLabels = { choose: t("editor.save"), cancel: t("editor.cancel") };

  return (
    <Screen wide>
      <Heading
        kicker={t("tabs.quotes")}
        title={id ? t("editor.editTitle") : t("editor.newTitle")}
      />

      <Card>
        <Text style={s.section}>{t("editor.client")}</Text>
        {addingClient ? (
          <ClientForm
            onDone={(newId) => {
              setClientId(newId);
              setAddingClient(false);
            }}
            onCancel={() => setAddingClient(false)}
          />
        ) : (
          <View style={s.chips}>
            {(clients.data ?? []).map((cl) => {
              const on = cl.id === clientId;
              return (
                <Pressable
                  key={cl.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setClientId(cl.id)}
                  style={[
                    s.chip,
                    on && { backgroundColor: c.accentSoft, borderColor: c.accentEdge },
                  ]}
                >
                  <Text style={[s.chipText, on && { color: c.onAccentSoft }]}>{cl.name}</Text>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              onPress={() => setAddingClient(true)}
              style={[s.chip, s.addChip]}
            >
              <Plus size={14} color={c.textSecondary} strokeWidth={1.75} />
              <Text style={s.chipText}>{t("editor.addClient")}</Text>
            </Pressable>
          </View>
        )}
      </Card>

      <Card>
        <Field
          label={t("editor.subject")}
          value={title}
          onChangeText={setTitle}
          placeholder={t("editor.subjectPlaceholder")}
        />
        <View style={s.pair}>
          <Pressable
            style={s.dateBox}
            accessibilityRole="button"
            onPress={() => setPicking("issued")}
          >
            <Text style={s.fieldLabel}>{t("editor.issuedOn")}</Text>
            <Text style={s.dateValue}>{formatDate(issuedOn, language)}</Text>
          </Pressable>
          <Pressable
            style={s.dateBox}
            accessibilityRole="button"
            onPress={() => setPicking("valid")}
          >
            <Text style={s.fieldLabel}>{t("editor.validUntil")}</Text>
            <Text style={s.dateValue}>{formatDate(validUntil, language)}</Text>
          </Pressable>
        </View>
        <DatePicker
          value={issuedOn}
          open={picking === "issued"}
          onChange={setIssuedOn}
          onClose={() => setPicking(null)}
          labels={datesLabels}
        />
        <DatePicker
          value={validUntil}
          open={picking === "valid"}
          onChange={setValidUntil}
          onClose={() => setPicking(null)}
          labels={datesLabels}
        />
      </Card>

      <Text style={s.section}>{t("editor.lines")}</Text>
      {lines.map((l, i) => (
        <Card key={l.key}>
          <View style={s.lineHead}>
            <Text style={s.fieldLabel}>#{i + 1}</Text>
            {lines.length > 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("editor.removeLine")}
                hitSlop={10}
                onPress={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
              >
                <Trash2 size={18} color={c.textFaint} strokeWidth={1.75} />
              </Pressable>
            ) : null}
          </View>
          <Field
            label={t("editor.label")}
            value={l.label}
            onChangeText={(v) => update(l.key, { label: v })}
            placeholder={t("editor.labelPlaceholder")}
          />
          <View style={s.pair}>
            <View style={s.small}>
              <Field
                label={t("editor.quantity")}
                value={l.quantity}
                onChangeText={(v) => update(l.key, { quantity: v })}
                keyboardType="decimal-pad"
              />
            </View>
            <View style={s.small}>
              <UnitSelect value={l.unit} onChange={(v) => update(l.key, { unit: v })} />
            </View>
            <View style={s.medium}>
              <Field
                label={t("editor.price")}
                value={l.price}
                onChangeText={(v) => update(l.key, { price: v })}
                keyboardType="decimal-pad"
                placeholder="0,00"
              />
            </View>
          </View>
          <View style={s.dateRow}>
            <View style={s.dateField}>
              <Field
                label={t("editor.lineDate")}
                value={l.date}
                onChangeText={(v) => update(l.key, { date: v })}
                placeholder={t("editor.lineDatePlaceholder")}
                keyboardType="numbers-and-punctuation"
                maxLength={10}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("editor.openCalendar")}
              onPress={() => setPickingLine(l.key)}
              style={s.calendarButton}
            >
              <CalendarDays size={20} color={c.text} strokeWidth={1.75} />
            </Pressable>
          </View>
          <DatePicker
            value={(() => {
              const d = parseLineDate(l.date);
              return d.ok && d.iso ? d.iso : issuedOn;
            })()}
            open={pickingLine === l.key}
            onChange={(iso) => update(l.key, { date: formatLineDate(iso) })}
            onClose={() => setPickingLine(null)}
            labels={datesLabels}
          />
          {vatApplicable ? (
            <View style={s.chips}>
              {VAT_RATES.map((rate) => {
                const on = l.vatRate === rate;
                return (
                  <Pressable
                    key={rate}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${t("editor.vat")} ${formatRate(rate, language)}`}
                    onPress={() => update(l.key, { vatRate: rate })}
                    style={[
                      s.chip,
                      on && { backgroundColor: c.accentSoft, borderColor: c.accentEdge },
                    ]}
                  >
                    <Text style={[s.chipText, on && { color: c.onAccentSoft }]}>
                      {formatRate(rate, language)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <Text style={s.lineTotal}>
            {formatCents(
              lineTotal({
                ...parsed[i],
                unitPriceCents: Math.max(0, parsed[i]?.unitPriceCents ?? 0),
              } as QuoteLine),
              language,
            )}
          </Text>
        </Card>
      ))}
      <Button
        variant="secondary"
        label={t("editor.addLine")}
        icon={<Plus size={18} color={c.text} strokeWidth={1.75} />}
        onPress={() => setLines((ls) => [...ls, emptyLine(defaultRate)])}
      />

      <Card>
        <Field
          label={t("editor.notes")}
          value={notes}
          onChangeText={setNotes}
          placeholder={t("editor.notesPlaceholder")}
          multiline
        />
        {!vatApplicable ? <Text style={s.meta}>{t("editor.noVat")}</Text> : null}
        {vatApplicable ? (
          <View style={s.totalRow}>
            <Text style={s.fieldLabel}>{t("doc.ht")}</Text>
            <Text style={s.amount}>{formatCents(totals.htCents, language)}</Text>
          </View>
        ) : null}
        {totals.vatByRate.map((v) => (
          <View key={v.rate} style={s.totalRow}>
            <Text style={s.fieldLabel}>
              {t("doc.vatLine", { rate: formatRate(v.rate, language) })}
            </Text>
            <Text style={s.amount}>{formatCents(v.vatCents, language)}</Text>
          </View>
        ))}
        <View style={s.totalRow}>
          <Text style={s.grandLabel}>{vatApplicable ? t("doc.ttc") : t("doc.ht")}</Text>
          <Text style={s.grand}>{formatCents(totals.ttcCents, language)}</Text>
        </View>
      </Card>

      {errors.map((e) => (
        <Notice key={e} tone="error" text={t(e)} />
      ))}
      <Button label={t("editor.save")} loading={save.isPending} onPress={submit} />
      <Button variant="ghost" label={t("editor.cancel")} onPress={() => router.back()} />
    </Screen>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    section: { ...textStyles.label, color: c.text },
    fieldLabel: { ...textStyles.kicker, color: c.textSecondary },
    meta: { ...textStyles.meta, color: c.textSecondary, fontVariant: undefined },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: c.edge,
      backgroundColor: c.surface,
    },
    addChip: { borderStyle: "dashed" },
    chipText: { ...textStyles.body, fontSize: 14, lineHeight: 18, color: c.text },
    pair: { flexDirection: "row", gap: space.sm, flexWrap: "wrap" },
    dateBox: {
      flexGrow: 1,
      flexBasis: 140,
      gap: 4,
      padding: space.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: c.edge,
    },
    dateValue: { ...textStyles.body, color: c.text },
    small: { flexGrow: 1, flexBasis: 80 },
    dateRow: { flexDirection: "row", alignItems: "flex-end", gap: space.sm },
    dateField: { flexGrow: 1, flexShrink: 1 },
    calendarButton: {
      width: 50,
      height: 50,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    medium: { flexGrow: 2, flexBasis: 130 },
    lineHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    lineTotal: {
      ...textStyles.label,
      color: c.text,
      alignSelf: "flex-end",
      fontVariant: ["tabular-nums"],
    },
    totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
    amount: { ...textStyles.body, color: c.text, fontVariant: ["tabular-nums"] },
    grandLabel: { ...textStyles.label, color: c.text },
    grand: { ...textStyles.h3, color: c.text, fontVariant: ["tabular-nums"] },
  });
