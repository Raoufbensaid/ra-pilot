/** Suivi public d'une demande : discussion en direct, réponse, note de satisfaction. */
import { formatTime, useErrorText } from "@ra/kit";
import {
  BrandMark,
  Button,
  Card,
  Field,
  Notice,
  radius,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { type PublicTicket, publicRate, publicReply, publicTicket } from "@/features/api";
import { language } from "@/i18n";

export default function FollowTicket() {
  const { t } = useTranslation();
  const c = useTheme();
  const errorText = useErrorText("support");
  const { token } = useLocalSearchParams<{ token: string }>();
  const [ticket, setTicket] = useState<PublicTicket | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [body, setBody] = useState("");
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    publicTicket(String(token))
      .then(setTicket)
      .catch(() => setInvalid(true));
  }, [token]);

  useEffect(() => {
    load();
    // Discussion en direct : on relit la demande toutes les 5 secondes.
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  const run = (p: Promise<unknown>, after: () => void) => {
    setBusy(true);
    setError(null);
    p.then(() => {
      after();
      load();
    })
      .catch((e) => setError(errorText(e)))
      .finally(() => setBusy(false));
  };

  return (
    <ScrollView
      contentContainerStyle={{ flexGrow: 1, padding: space.lg, backgroundColor: c.background }}
    >
      <View style={{ width: "100%", maxWidth: 640, alignSelf: "center", gap: space.md }}>
        <BrandMark name={ticket?.org_name ?? "Ra Support"} />
        {invalid ? <Notice tone="error" text={t("public.invalid")} /> : null}
        {ticket ? (
          <>
            <Text style={[textStyles.display, { color: c.text }]}>
              {t("public.ticketTitle", { number: ticket.number })}
            </Text>
            <Text style={[textStyles.body, { color: c.textSecondary }]}>
              {ticket.subject} · {t(`status.${ticket.status}`)}
            </Text>
            <View style={{ gap: space.sm }}>
              {ticket.messages.map((m) => {
                const mine = m.kind === "customer";
                return (
                  <View
                    key={`${m.at}-${m.kind}`}
                    style={{
                      alignSelf: mine ? "flex-end" : "flex-start",
                      maxWidth: "88%",
                      backgroundColor: mine ? c.surface : c.accentSoft,
                      borderRadius: radius.md,
                      padding: space.sm,
                      gap: 4,
                    }}
                  >
                    <Text style={[textStyles.meta, { color: c.textSecondary }]}>
                      {mine ? t("public.you") : m.by} · {formatTime(m.at, language)}
                    </Text>
                    <Text style={[textStyles.body, { color: c.text }]}>{m.body}</Text>
                  </View>
                );
              })}
            </View>
            {ticket.status === "closed" ? <Notice tone="info" text={t("public.closed")} /> : null}
            {ticket.status !== "closed" ? (
              <Card>
                <Field
                  label={t("public.replyPlaceholder")}
                  value={body}
                  onChangeText={setBody}
                  multiline
                  maxLength={10000}
                />
                <Text style={[textStyles.meta, { color: c.textFaint }]}>{t("public.live")}</Text>
                <Button
                  label={t("public.reply")}
                  disabled={!body.trim()}
                  loading={busy}
                  onPress={() => run(publicReply(String(token), body), () => setBody(""))}
                />
              </Card>
            ) : null}
            {(ticket.status === "solved" || ticket.status === "closed") && ticket.csat === null ? (
              <Card>
                <Text style={[textStyles.label, { color: c.text }]}>{t("public.rate")}</Text>
                <View style={{ flexDirection: "row", gap: space.xs }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Button
                      key={n}
                      variant={score >= n ? "primary" : "secondary"}
                      label={`${n} ★`}
                      onPress={() => setScore(n)}
                    />
                  ))}
                </View>
                <Field
                  label={t("public.rateComment")}
                  value={comment}
                  onChangeText={setComment}
                  maxLength={1000}
                />
                <Button
                  label={t("public.rateSend")}
                  disabled={!score}
                  loading={busy}
                  onPress={() => run(publicRate(String(token), score, comment), () => undefined)}
                />
              </Card>
            ) : null}
            {ticket.csat !== null ? <Notice tone="info" text={t("public.thanks")} /> : null}
            {error ? <Notice tone="error" text={error} /> : null}
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}
