/** Page de contact publique : aide en libre-service, puis demande ou discussion. */
import { useErrorText } from "@ra/kit";
import { suggestArticles } from "@ra/support-core";
import { BrandMark, Button, Card, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { type PublicForm, publicForm, publicUrl, submitPublic } from "@/features/api";

export default function ContactPage() {
  const { t } = useTranslation();
  const c = useTheme();
  const errorText = useErrorText("support");
  const { key } = useLocalSearchParams<{ key: string }>();
  const [form, setForm] = useState<PublicForm | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [f, setF] = useState({ name: "", email: "", subject: "", body: "" });
  const [open, setOpen] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  useEffect(() => {
    publicForm(String(key))
      .then(setForm)
      .catch(() => setInvalid(true));
  }, [key]);

  const hints = form ? suggestArticles(`${f.subject} ${f.body}`, form.articles) : [];
  const shown = f.subject || f.body ? hints : (form?.articles ?? []).slice(0, 5);

  const send = (channel: "form" | "chat") => {
    setSending(true);
    setError(null);
    submitPublic({ key: String(key), ...f, channel })
      .then((token) => {
        if (channel === "chat") router.replace(`/s/${token}` as never);
        else setSent(token);
      })
      .catch((e) => setError(errorText(e)))
      .finally(() => setSending(false));
  };

  return (
    <ScrollView
      contentContainerStyle={{ flexGrow: 1, padding: space.lg, backgroundColor: c.background }}
    >
      <View style={{ width: "100%", maxWidth: 640, alignSelf: "center", gap: space.md }}>
        <BrandMark name={form?.org_name ?? "Ra Support"} />
        <Text style={[textStyles.display, { color: c.text }]}>{t("public.title")}</Text>
        {invalid ? <Notice tone="error" text={t("public.invalid")} /> : null}
        {form && shown.length ? (
          <Card>
            <Text style={[textStyles.kicker, { color: c.textSecondary }]}>{t("public.help")}</Text>
            {shown.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => setOpen(open === a.id ? null : a.id)}
                accessibilityRole="button"
              >
                <Text style={[textStyles.label, { color: c.text }]}>
                  {open === a.id ? "▾" : "▸"} {a.title}
                </Text>
                {open === a.id ? (
                  <Text style={[textStyles.body, { color: c.textSecondary }]}>{a.body}</Text>
                ) : null}
              </Pressable>
            ))}
          </Card>
        ) : null}
        {form && sent ? (
          <Card>
            <Notice tone="info" text={t("public.sent")} />
            <Text selectable style={[textStyles.body, { color: c.text }]}>
              {publicUrl(`/s/${sent}`)}
            </Text>
            <Button
              label={t("public.open")}
              onPress={() => router.replace(`/s/${sent}` as never)}
            />
          </Card>
        ) : null}
        {form && !sent ? (
          <Card>
            <Field
              label={t("public.name")}
              value={f.name}
              onChangeText={(v) => setF({ ...f, name: v })}
              maxLength={200}
            />
            <Field
              label={t("public.email")}
              value={f.email}
              onChangeText={(v) => setF({ ...f, email: v })}
              keyboardType="email-address"
              autoCapitalize="none"
              maxLength={200}
            />
            <Field
              label={t("public.subject")}
              value={f.subject}
              onChangeText={(v) => setF({ ...f, subject: v })}
              maxLength={300}
            />
            <Field
              label={t("public.message")}
              value={f.body}
              onChangeText={(v) => setF({ ...f, body: v })}
              multiline
              maxLength={10000}
            />
            {error ? <Notice tone="error" text={error} /> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
              <Button label={t("public.send")} loading={sending} onPress={() => send("form")} />
              <Button
                variant="secondary"
                label={t("public.chat")}
                disabled={sending}
                onPress={() => send("chat")}
              />
            </View>
          </Card>
        ) : null}
      </View>
    </ScrollView>
  );
}
