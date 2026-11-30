/**
 * Page publique d'un devis : le client le lit, puis l'accepte (« Bon pour
 * accord », avec son nom) ou le refuse. Aucun compte n'est nécessaire ; seul
 * le lien (jeton de 256 bits) donne accès à ce devis-là.
 */
import {
  Button,
  Card,
  confirm,
  Field,
  Notice,
  type Palette,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import type { Party, VatPartRow } from "@/features/api";
import { type QuoteDoc, QuoteDocument } from "@/features/document";
import { exportPdf } from "@/features/pdf";
import { Screen, StatePill } from "@/features/ui";
import { supabase } from "@/lib/supabase";

interface PublicQuote {
  state: "invalid" | "sent" | "accepted" | "refused" | "expired";
  number: string;
  title: string;
  issued_on: string;
  valid_until: string;
  notes: string;
  vat_applicable: boolean;
  ht_cents: number;
  ttc_cents: number;
  vat_by_rate: VatPartRow[];
  company: Party;
  client: Party;
  responded_at: string | null;
  responder_name: string | null;
  lines: {
    label: string;
    quantity: number;
    unit: string;
    unit_price_cents: number;
    vat_rate: number;
    date: string | null;
  }[];
}

function toDoc(p: PublicQuote): QuoteDoc {
  return {
    number: p.number,
    title: p.title,
    issuedOn: p.issued_on,
    validUntil: p.valid_until,
    notes: p.notes,
    vatApplicable: p.vat_applicable,
    company: p.company,
    client: p.client,
    lines: p.lines.map((l) => ({
      label: l.label,
      quantity: Number(l.quantity),
      unit: l.unit,
      unitPriceCents: Number(l.unit_price_cents),
      vatRate: l.vat_rate,
      date: l.date,
    })),
    htCents: Number(p.ht_cents),
    vatByRate: p.vat_by_rate,
    ttcCents: Number(p.ttc_cents),
    responderName: p.responder_name,
    respondedAt: p.responded_at,
    accepted: p.state === "accepted",
  };
}

export default function PublicQuote() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const { token } = useLocalSearchParams<{ token: string }>();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const view = useQuery({
    queryKey: ["public-quote", token],
    queryFn: async (): Promise<PublicQuote> => {
      const { data, error: e } = await supabase.rpc("token_view_quote", { p_token: token });
      if (e) throw e;
      return data as PublicQuote;
    },
  });

  const respond = useMutation({
    mutationFn: async (accept: boolean): Promise<PublicQuote> => {
      const { data, error: e } = await supabase.rpc("token_respond_quote", {
        p_token: token,
        p_accept: accept,
        p_name: name,
      });
      if (e) throw e;
      return data as PublicQuote;
    },
    onSuccess: () => void view.refetch(),
    onError: () => setError(t("public.error")),
  });

  const accept = () => {
    if (name.trim().length < 2) {
      setError(t("public.nameRequired"));
      return;
    }
    setError(null);
    respond.mutate(true);
  };

  const p = view.data;
  if (!p) {
    return (
      <Screen>
        {view.isError ? (
          <Notice tone="error" text={t("public.error")} />
        ) : (
          <View style={s.center}>
            <ActivityIndicator color={c.accent} />
            <Text style={s.muted}>{t("public.loading")}</Text>
          </View>
        )}
      </Screen>
    );
  }
  if (p.state === "invalid") {
    return (
      <Screen>
        <Notice tone="error" text={t("public.invalid")} />
      </Screen>
    );
  }

  const doc = toDoc(p);
  return (
    <Screen wide>
      <View style={s.status}>
        <StatePill state={p.state} />
        {p.state === "accepted" ? <Text style={s.ok}>{t("public.accepted")}</Text> : null}
        {p.state === "refused" ? <Text style={s.muted}>{t("public.refused")}</Text> : null}
      </View>
      {p.state === "expired" ? <Notice tone="error" text={t("public.expired")} /> : null}

      <QuoteDocument doc={doc} />

      {p.state === "sent" ? (
        <Card>
          <Text style={s.title}>{t("public.answerTitle")}</Text>
          <Field
            label={t("public.nameLabel")}
            value={name}
            onChangeText={(v) => {
              setError(null);
              setName(v);
            }}
            placeholder={t("public.namePlaceholder")}
            autoComplete="name"
          />
          {error ? <Notice tone="error" text={error} /> : null}
          <Button label={t("public.accept")} loading={respond.isPending} onPress={accept} />
          <Button
            variant="ghost"
            label={t("public.refuse")}
            onPress={() =>
              confirm(t("public.refuseConfirm"), t("public.refuse"), t("editor.cancel"), () => {
                setError(null);
                respond.mutate(false);
              })
            }
          />
        </Card>
      ) : null}

      <Button variant="secondary" label={t("quote.pdf")} onPress={() => void exportPdf(doc, t)} />
      <Text style={s.footer}>{t("public.poweredBy")}</Text>
    </Screen>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    center: { alignItems: "center", gap: space.sm, paddingTop: space.xl },
    muted: { ...textStyles.body, color: c.textMuted },
    ok: { ...textStyles.label, color: c.okInk },
    status: { flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" },
    title: { ...textStyles.label, color: c.text },
    footer: { ...textStyles.meta, color: c.textFaint, textAlign: "center" },
  });
