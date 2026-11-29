/**
 * Lien unique d'un invité créancier : le total qu'il doit recevoir sur le
 * bilan, le détail par personne, et la confirmation de tout d'un coup ou
 * personne par personne (même en partie).
 */

import {
  Button,
  Field,
  font,
  Notice,
  type Palette,
  radius,
  slab,
  space,
  Text,
  useTheme,
} from "@ra/ui";
import { CheckCircle2 } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { language } from "@/i18n";
import { formatCents, parseEuros } from "@/lib/format";
import { type LinkReceipts, type LinkView, linkErrorMessage, useLinkAct } from "./api";
import { LinkCard, LinkPage, LinkText } from "./link-page";

const money = (cents: number) => formatCents(cents, language);
const toText = (cents: number) =>
  (cents / 100).toFixed(2).replace(".", language === "fr" ? "," : ".");

type Line = LinkReceipts["lines"][number];

/** Montants saisis, ligne par ligne ; null si l'un d'eux n'est pas valable. */
function readAmounts(lines: Line[], texts: Record<string, string>) {
  const amounts: Record<string, number> = {};
  let total = 0;
  for (const line of lines) {
    const text = (texts[line.repayment_id] ?? "").trim();
    const cents = text === "" ? 0 : parseEuros(text);
    if (cents === null || cents < 0 || cents > line.remaining_cents) return null;
    if (cents > 0) amounts[line.repayment_id] = cents;
    total += cents;
  }
  return { amounts, total };
}

export function ReceiptsLink({ token, data }: { token: string; data: LinkView }) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const act = useLinkAct(token);
  const receipts = data.receipts;
  const open = (receipts?.lines ?? []).filter((l) => l.remaining_cents > 0);
  const [partial, setPartial] = useState(false);
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(open.map((l) => [l.repayment_id, toText(l.remaining_cents)])),
  );
  const [rest, setRest] = useState<number | null>(null);

  if (rest !== null) {
    return (
      <LinkPage
        title={
          rest <= 0
            ? t("links.receipts.doneAll")
            : t("links.receipts.donePartial", { rest: money(rest) })
        }
      >
        <LinkCard>
          <View style={s.doneIcon}>
            <CheckCircle2 size={40} color={c.accent} />
          </View>
          <LinkText muted>{t("links.expense.doneHint")}</LinkText>
        </LinkCard>
      </LinkPage>
    );
  }
  if (!receipts) return null;

  const total = receipts.total_remaining_cents;
  const read = readAmounts(open, texts);
  const intro = `${t("links.expense.hello", { name: data.member_name ?? "" })} ${t("links.receipts.intro", { team: data.team_name ?? "", amount: money(total) })}`;

  return (
    <LinkPage title={t("links.receipts.title")}>
      <LinkText>{intro}</LinkText>
      <LinkCard>
        <View style={s.highlight}>
          <Text style={[s.label, { color: c.onAccentSoft }]}>{t("links.receipts.total")}</Text>
          <Text style={[s.strong, { color: c.onAccentSoft }]}>{money(total)}</Text>
        </View>
        {open.map((line) => (
          <View key={line.repayment_id} style={s.line}>
            <View style={s.row}>
              <Text style={[s.name, s.flex]}>{line.from_name}</Text>
              <Text style={s.value}>
                {t("links.receipts.line", { amount: money(line.remaining_cents) })}
              </Text>
            </View>
            {line.confirmed_cents > 0 ? (
              <Text style={s.muted}>
                {t("links.receipts.already", { amount: money(line.confirmed_cents) })}
              </Text>
            ) : null}
            {line.declared_cents > line.confirmed_cents ? (
              <Text style={s.muted}>
                {t("settlement.declaredInfo", {
                  name: line.from_name,
                  amount: money(line.declared_cents),
                })}
              </Text>
            ) : null}
          </View>
        ))}
      </LinkCard>

      {act.isError ? <Notice tone="error" text={linkErrorMessage(act.error, t)} /> : null}

      {partial ? (
        <LinkCard>
          <LinkText muted>{t("links.receipts.partialHint")}</LinkText>
          {open.map((line) => {
            const text = texts[line.repayment_id] ?? "";
            const cents = text.trim() === "" ? 0 : parseEuros(text);
            const bad = cents === null || cents > line.remaining_cents;
            return (
              <Field
                key={line.repayment_id}
                label={t("links.receipts.amountFrom", { name: line.from_name })}
                value={text}
                onChangeText={(v) => setTexts((prev) => ({ ...prev, [line.repayment_id]: v }))}
                keyboardType="decimal-pad"
                inputMode="decimal"
                error={
                  bad
                    ? t("settlement.amountInvalid", { max: money(line.remaining_cents) })
                    : undefined
                }
              />
            );
          })}
          {read && read.total === 0 ? (
            <Notice tone="error" text={t("links.receipts.nothing")} />
          ) : null}
          <Button
            label={t("links.receipts.sendPartial")}
            disabled={!read || read.total === 0}
            loading={act.isPending}
            onPress={() =>
              read &&
              act.mutate(
                { action: "confirm", amounts: read.amounts },
                { onSuccess: () => setRest(total - read.total) },
              )
            }
          />
          <Button
            variant="ghost"
            label={t("links.receipts.back")}
            onPress={() => setPartial(false)}
          />
        </LinkCard>
      ) : (
        <View style={s.actions}>
          <Button
            label={t("links.receipts.confirmAll")}
            loading={act.isPending}
            onPress={() => act.mutate({ action: "confirm_all" }, { onSuccess: () => setRest(0) })}
          />
          <Button
            variant="secondary"
            label={t("links.receipts.partial")}
            onPress={() => setPartial(true)}
          />
        </View>
      )}
      <LinkText muted>{t("links.receipts.hint")}</LinkText>
    </LinkPage>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    row: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: space.md,
    },
    line: {
      gap: 2,
      paddingVertical: space.xs,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
    },
    label: { color: c.textMuted, fontSize: font.small, flexShrink: 1 },
    value: {
      fontVariant: ["tabular-nums"],
      color: c.text,
      fontSize: font.small,
      textAlign: "right",
    },
    strong: {
      fontVariant: ["tabular-nums"],
      color: c.text,
      fontSize: font.body,
      fontWeight: "700",
    },
    name: { color: c.text, fontSize: font.small, fontWeight: "600" },
    muted: { color: c.textMuted, fontSize: font.tiny, lineHeight: 18 },
    highlight: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      backgroundColor: c.accentSoft,
      borderRadius: radius.md,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      boxShadow: slab(c.accentEdge, 3),
    },
    actions: { gap: space.sm },
    doneIcon: { alignItems: "center", paddingVertical: space.sm },
  });
