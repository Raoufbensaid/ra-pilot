/** Fiche d'un devis : aperçu, envoi, lien du client, PDF et réponses. */
import { quoteState } from "@ra/devis-core";
import {
  Button,
  Card,
  confirm,
  Notice,
  type Palette,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Platform, Pressable, Share, StyleSheet, View } from "react-native";
import {
  errorCode,
  type Quote,
  quoteLink,
  useClients,
  useCompany,
  useDeleteQuote,
  useDuplicateQuote,
  useQuote,
  useRenewLink,
  useSendQuote,
  useSetStatus,
} from "@/features/api";
import { type QuoteDoc, QuoteDocument } from "@/features/document";
import { exportPdf } from "@/features/pdf";
import { Screen, StatePill } from "@/features/ui";
import { language } from "@/i18n";
import { formatDate, todayIso } from "@/lib/format";

export default function QuoteScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const { id } = useLocalSearchParams<{ id: string }>();
  const quote = useQuote(id);
  const company = useCompany();
  const clients = useClients();
  const send = useSendQuote();
  const renew = useRenewLink();
  const setStatus = useSetStatus();
  const duplicate = useDuplicateQuote();
  const remove = useDeleteQuote();
  const [link, setLink] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fail = (e: unknown) => {
    const code = errorCode(e);
    setError(
      code && ["company_missing", "invalid_quote", "quote_locked"].includes(code)
        ? t(`quote.errors.${code}`)
        : t("quote.errors.generic"),
    );
  };

  if (!quote.data) {
    return (
      <Screen>
        {quote.isError ? (
          <Notice tone="error" text={t("quote.errors.generic")} />
        ) : (
          <ActivityIndicator color={c.accent} />
        )}
      </Screen>
    );
  }

  const q: Quote = quote.data;
  const state = quoteState(q.status, q.validUntil, todayIso());
  const draftClient = (clients.data ?? []).find((cl) => cl.id === q.clientId) ?? null;
  const doc: QuoteDoc = {
    number: q.number,
    title: q.title,
    issuedOn: q.issuedOn,
    validUntil: q.validUntil,
    notes: q.notes,
    vatApplicable: q.vatApplicable,
    // Un brouillon montre l'entreprise et le client actuels ; un devis envoyé, sa copie figée.
    company:
      q.company ??
      (company.data
        ? {
            name: company.data.name,
            address: company.data.address,
            email: company.data.email,
            phone: company.data.phone,
            siret: company.data.siret,
            vat_number: company.data.vatApplicable ? company.data.vatNumber : "",
            payment_terms: company.data.paymentTerms,
          }
        : null),
    client: q.client ?? draftClient,
    lines: q.lines,
    htCents: q.htCents,
    vatByRate: q.vatByRate,
    ttcCents: q.ttcCents,
    responderName: q.responderName,
    respondedAt: q.respondedAt,
    accepted: q.status === "accepted",
  };

  const run = <T,>(action: () => Promise<T>, then?: (v: T) => void) => {
    setError(null);
    setInfo(null);
    action().then(then, fail);
  };

  const showLink = (token: string) => setLink(quoteLink(token));

  const copy = async () => {
    if (!link) return;
    await Clipboard.setStringAsync(link);
    setInfo(t("quote.copied"));
  };

  const share = async () => {
    if (!link) return;
    const message = t("quote.shareMessage", { number: q.number ?? "", link });
    if (Platform.OS === "web" && typeof navigator !== "undefined" && !navigator.share) {
      await copy();
      return;
    }
    await Share.share({ message }).catch(() => undefined);
  };

  return (
    <Screen wide>
      <Pressable
        accessibilityRole="link"
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        style={s.back}
      >
        <ArrowLeft size={18} color={c.textSecondary} strokeWidth={1.75} />
        <Text style={s.backText}>{t("quote.back")}</Text>
      </Pressable>

      <View style={s.status}>
        <StatePill state={state} />
        {q.respondedAt && (q.status === "accepted" || q.status === "refused") ? (
          <Text style={s.meta}>
            {q.responseVia === "link" && q.responderName
              ? t("quote.answeredLink", {
                  name: q.responderName,
                  date: formatDate(q.respondedAt.slice(0, 10), language),
                })
              : t("quote.answeredOwner", {
                  date: formatDate(q.respondedAt.slice(0, 10), language),
                })}
          </Text>
        ) : null}
      </View>

      {error ? <Notice tone="error" text={error} /> : null}
      {info ? <Notice text={info} /> : null}

      {link ? (
        <Card tone="accent">
          <Text style={s.label}>{t("quote.link")}</Text>
          <Text style={s.link} selectable>
            {link}
          </Text>
          <View style={s.actions}>
            <View style={s.grow}>
              <Button variant="secondary" label={t("quote.copy")} onPress={() => void copy()} />
            </View>
            <View style={s.grow}>
              <Button variant="secondary" label={t("quote.share")} onPress={() => void share()} />
            </View>
          </View>
        </Card>
      ) : null}

      {q.status === "draft" ? (
        <Card>
          <Text style={s.meta}>{t("quote.sendHint")}</Text>
          <Button
            label={t("quote.send")}
            loading={send.isPending}
            onPress={() =>
              run(
                () => send.mutateAsync(q.id),
                (r) => {
                  showLink(r.token);
                  setInfo(t("quote.sent", { number: r.number }));
                },
              )
            }
          />
          <View style={s.actions}>
            <View style={s.grow}>
              <Button
                variant="secondary"
                label={t("quote.edit")}
                onPress={() => router.push(`/quote/edit?id=${q.id}`)}
              />
            </View>
            <View style={s.grow}>
              <Button
                variant="danger"
                label={t("quote.delete")}
                onPress={() =>
                  confirm(t("quote.deleteConfirm"), t("quote.delete"), t("editor.cancel"), () =>
                    run(
                      () => remove.mutateAsync(q.id),
                      () => router.replace("/"),
                    ),
                  )
                }
              />
            </View>
          </View>
        </Card>
      ) : null}

      {state === "sent" && !link ? (
        <Card>
          <Text style={s.meta}>{t("quote.renewHint")}</Text>
          <Button
            variant="secondary"
            label={t("quote.renew")}
            loading={renew.isPending}
            onPress={() => run(() => renew.mutateAsync(q.id), showLink)}
          />
        </Card>
      ) : null}

      {q.status !== "draft" ? (
        <View style={s.actions}>
          {q.status !== "accepted" ? (
            <View style={s.grow}>
              <Button
                variant="secondary"
                label={t("quote.markAccepted")}
                onPress={() => run(() => setStatus.mutateAsync({ id: q.id, status: "accepted" }))}
              />
            </View>
          ) : null}
          {q.status !== "refused" ? (
            <View style={s.grow}>
              <Button
                variant="secondary"
                label={t("quote.markRefused")}
                onPress={() => run(() => setStatus.mutateAsync({ id: q.id, status: "refused" }))}
              />
            </View>
          ) : null}
          {q.status !== "sent" ? (
            <View style={s.grow}>
              <Button
                variant="ghost"
                label={t("quote.reopen")}
                onPress={() => run(() => setStatus.mutateAsync({ id: q.id, status: "sent" }))}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      <QuoteDocument doc={doc} />

      <View style={s.actions}>
        <View style={s.grow}>
          <Button
            variant="secondary"
            label={t("quote.pdf")}
            onPress={() => void exportPdf(doc, t)}
          />
        </View>
        <View style={s.grow}>
          <Button
            variant="secondary"
            label={t("quote.duplicate")}
            loading={duplicate.isPending}
            onPress={() =>
              run(
                () => duplicate.mutateAsync(q.id),
                (newId) => router.replace(`/quote/edit?id=${newId}`),
              )
            }
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    back: { flexDirection: "row", alignItems: "center", gap: space.xs, alignSelf: "flex-start" },
    backText: { ...textStyles.label, color: c.textSecondary },
    status: { flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" },
    meta: { ...textStyles.meta, color: c.textSecondary, fontVariant: undefined },
    label: { ...textStyles.label, color: c.onAccentSoft },
    link: { ...textStyles.body, fontSize: 14, color: c.onAccentSoft },
    actions: { flexDirection: "row", gap: space.sm, flexWrap: "wrap" },
    grow: { flexGrow: 1, flexBasis: 140 },
  });
