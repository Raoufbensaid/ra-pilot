/**
 * Le devis tel que le client le lit : même contenu dans l'app, sur la page
 * publique et dans le PDF (voir pdf.ts).
 */
import { formatRate, lineTotal, type QuoteLine } from "@ra/devis-core";
import { type Palette, radius, shadow, space, Text, textStyles, useTheme } from "@ra/ui";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { language } from "@/i18n";
import { formatCents, formatDate } from "@/lib/format";
import type { Party, VatPartRow } from "./api";

export interface QuoteDoc {
  number: string | null;
  title: string;
  issuedOn: string;
  validUntil: string;
  notes: string;
  vatApplicable: boolean;
  company: Party | null;
  client: Party | null;
  lines: QuoteLine[];
  htCents: number;
  vatByRate: VatPartRow[];
  ttcCents: number;
  responderName: string | null;
  respondedAt: string | null;
  accepted: boolean;
}

export function partyLines(p: Party | null, withIds: boolean): string[] {
  if (!p) return [];
  return [
    p.company && p.company !== p.name ? p.company : null,
    p.address,
    [p.email, p.phone].filter(Boolean).join(" · "),
    withIds && p.siret ? `SIRET ${p.siret}` : null,
    withIds && p.vat_number ? `TVA ${p.vat_number}` : null,
  ].filter((x): x is string => Boolean(x?.trim()));
}

function quantityText(q: number): string {
  return language === "fr" ? String(q).replace(".", ",") : String(q);
}

export function QuoteDocument({ doc }: { doc: QuoteDoc }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const money = (cents: number) => formatCents(cents, language);
  return (
    <View style={s.paper}>
      <View style={s.head}>
        <View style={s.flex}>
          <Text style={s.kind}>{t("doc.quote")}</Text>
          <Text style={s.number}>{doc.number ?? t("doc.draft")}</Text>
        </View>
        <View style={s.dates}>
          <Text style={s.meta}>
            {t("doc.issuedOn")} · {formatDate(doc.issuedOn, language)}
          </Text>
          <Text style={s.meta}>
            {t("doc.validUntil")} · {formatDate(doc.validUntil, language)}
          </Text>
        </View>
      </View>

      <View style={s.parties}>
        <View style={s.party}>
          <Text style={s.label}>{t("doc.from")}</Text>
          <Text style={s.partyName}>{doc.company?.name || "—"}</Text>
          {partyLines(doc.company, true).map((l) => (
            <Text key={l} style={s.small}>
              {l}
            </Text>
          ))}
        </View>
        <View style={s.party}>
          <Text style={s.label}>{t("doc.to")}</Text>
          <Text style={s.partyName}>{doc.client?.name || "—"}</Text>
          {partyLines(doc.client, false).map((l) => (
            <Text key={l} style={s.small}>
              {l}
            </Text>
          ))}
        </View>
      </View>

      {doc.title ? (
        <Text style={s.subject}>
          <Text style={s.label}>{t("doc.subject")} · </Text>
          {doc.title}
        </Text>
      ) : null}

      <View>
        <View style={[s.row, s.headerRow]}>
          <Text style={[s.th, s.cDesc]}>{t("doc.designation")}</Text>
          <Text style={[s.th, s.cNum]}>{t("doc.qty")}</Text>
          <Text style={[s.th, s.cNum]}>{t("doc.unitPrice")}</Text>
          {doc.vatApplicable ? <Text style={[s.th, s.cVat]}>{t("doc.vat")}</Text> : null}
          <Text style={[s.th, s.cNum]}>{t("doc.total")}</Text>
        </View>
        {doc.lines.map((l, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: les lignes d'un devis ne bougent pas ; la position est leur identité.
          <View key={i} style={[s.row, s.line]}>
            <View style={s.cDesc}>
              <Text style={s.td}>{l.label}</Text>
              {l.date ? <Text style={s.lineDate}>{formatDate(l.date, language)}</Text> : null}
            </View>
            <Text style={[s.td, s.cNum]}>
              {quantityText(l.quantity)}
              {l.unit ? ` ${l.unit}` : ""}
            </Text>
            <Text style={[s.td, s.cNum]}>{money(l.unitPriceCents)}</Text>
            {doc.vatApplicable ? (
              <Text style={[s.td, s.cVat]}>{formatRate(l.vatRate, language)}</Text>
            ) : null}
            <Text style={[s.td, s.cNum]}>{money(lineTotal(l))}</Text>
          </View>
        ))}
      </View>

      <View style={s.totals}>
        {doc.vatApplicable ? (
          <View style={s.totalRow}>
            <Text style={s.small}>{t("doc.ht")}</Text>
            <Text style={s.amount}>{money(doc.htCents)}</Text>
          </View>
        ) : null}
        {doc.vatByRate.map((v) => (
          <View key={v.rate} style={s.totalRow}>
            <Text style={s.small}>{t("doc.vatLine", { rate: formatRate(v.rate, language) })}</Text>
            <Text style={s.amount}>{money(v.vat_cents)}</Text>
          </View>
        ))}
        <View style={[s.totalRow, s.grand]}>
          <Text style={s.grandLabel}>{doc.vatApplicable ? t("doc.ttc") : t("doc.ht")}</Text>
          <Text style={s.grandAmount}>{money(doc.ttcCents)}</Text>
        </View>
        {!doc.vatApplicable ? <Text style={s.small}>{t("doc.franchise")}</Text> : null}
      </View>

      {doc.company?.payment_terms ? (
        <Text style={s.small}>
          <Text style={s.label}>{t("doc.payment")} · </Text>
          {doc.company.payment_terms}
        </Text>
      ) : null}
      {doc.notes ? <Text style={s.small}>{doc.notes}</Text> : null}

      {doc.accepted && doc.responderName && doc.respondedAt ? (
        <View style={[s.agreed, { backgroundColor: c.okBg }]}>
          <Text style={[s.label, { color: c.okInk }]}>{t("doc.agreement")}</Text>
          <Text style={[s.small, { color: c.okInk }]}>
            {t("doc.agreedBy", {
              name: doc.responderName,
              date: formatDate(doc.respondedAt.slice(0, 10), language),
            })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    paper: {
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      padding: space.lg,
      gap: space.lg,
      boxShadow: shadow.block,
    },
    flex: { flex: 1 },
    head: { flexDirection: "row", gap: space.md, flexWrap: "wrap" },
    kind: { ...textStyles.kicker, color: c.accent },
    number: { ...textStyles.title, color: c.text },
    dates: { gap: 2, alignItems: "flex-end" },
    meta: { ...textStyles.meta, color: c.textSecondary },
    parties: { flexDirection: "row", flexWrap: "wrap", gap: space.lg },
    party: { flexGrow: 1, flexBasis: 200, gap: 2 },
    label: { ...textStyles.meta, color: c.textFaint },
    partyName: { ...textStyles.label, color: c.text },
    small: { ...textStyles.body, fontSize: 14, lineHeight: 20, color: c.textSecondary },
    subject: { ...textStyles.body, color: c.text },
    row: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
    headerRow: { paddingBottom: space.xs, borderBottomWidth: 1, borderBottomColor: c.edge },
    line: {
      paddingVertical: space.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.edge,
    },
    th: { ...textStyles.meta, color: c.textFaint },
    td: { ...textStyles.body, fontSize: 14, lineHeight: 20, color: c.text },
    cDesc: { flex: 3 },
    lineDate: { ...textStyles.meta, color: c.textSecondary },
    cNum: { flex: 1.4, textAlign: "right", fontVariant: ["tabular-nums"] },
    cVat: { flex: 0.9, textAlign: "right" },
    totals: { alignSelf: "flex-end", minWidth: 240, gap: 4 },
    totalRow: { flexDirection: "row", justifyContent: "space-between", gap: space.lg },
    amount: { ...textStyles.body, fontSize: 14, color: c.text, fontVariant: ["tabular-nums"] },
    grand: { borderTopWidth: 1, borderTopColor: c.edge, paddingTop: space.xs, marginTop: 2 },
    grandLabel: { ...textStyles.label, color: c.text },
    grandAmount: { ...textStyles.h3, color: c.text, fontVariant: ["tabular-nums"] },
    agreed: { borderRadius: radius.md, padding: space.md, gap: 2 },
  });
