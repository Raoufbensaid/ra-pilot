/** Nouvelle demande : un PDF, un titre, la personne qui signe, une date limite. */
import { DEFAULT_DAYS, formatBytes, validateRequest } from "@ra/sign-core";
import { Button, Card, Field, Notice, Text, textStyles, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { FileText } from "lucide-react-native";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { addDays, errorCode, useCreateRequest, useRequests } from "@/features/api";
import { DateField } from "@/features/date-field";
import { FilePicker } from "@/features/file-picker";
import { Heading, Screen } from "@/features/ui";
import { language } from "@/i18n";
import { todayIso } from "@/lib/format";

export default function NewRequest() {
  const { t } = useTranslation();
  const c = useTheme();
  const requests = useRequests();
  const create = useCreateRequest();
  const today = todayIso();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [senderName, setSenderName] = useState("");
  const [signerName, setSignerName] = useState("");
  const [signerEmail, setSignerEmail] = useState("");
  const [message, setMessage] = useState("");
  const [expiresOn, setExpiresOn] = useState<string | null>(addDays(today, DEFAULT_DAYS));
  const [errors, setErrors] = useState<string[]>([]);

  // L'expéditeur reprend le nom de la dernière demande.
  const lastSender = requests.data?.[0]?.senderName;
  useEffect(() => {
    if (lastSender) setSenderName((s) => s || lastSender);
  }, [lastSender]);

  const pick = (f: File) => {
    setErrors([]);
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.pdf$/i, "").slice(0, 200));
  };

  const submit = () => {
    const found: string[] = validateRequest(
      {
        title,
        signerName,
        signerEmail,
        fileBytes: file?.size ?? 0,
        fileType:
          file?.type || (file?.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : ""),
        expiresOn: expiresOn ?? "",
      },
      today,
    ).map((e) => `form.errors.${e}`);
    if (senderName.trim() === "") found.push("form.errors.sender_missing");
    setErrors(found);
    if (found.length > 0 || !file || !expiresOn) return;
    create.mutate(
      { file, title, message, senderName, signerName, signerEmail, expiresOn },
      {
        onSuccess: ({ id, token }) =>
          router.replace({ pathname: "/request/[id]", params: { id, token } }),
        onError: (e) =>
          setErrors([errorCode(e) === "upload" ? "form.errors.upload" : "form.errors.save"]),
      },
    );
  };

  return (
    <Screen>
      <Heading kicker={t("list.kicker")} title={t("form.title")} />
      <Card>
        <Text style={[textStyles.kicker, { color: c.textSecondary }]}>{t("form.file")}</Text>
        {file ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <FileText size={22} color={c.accent} strokeWidth={1.75} />
            <View style={{ flex: 1 }}>
              <Text style={[textStyles.label, { color: c.text }]} numberOfLines={1}>
                {file.name}
              </Text>
              <Text style={[textStyles.meta, { color: c.textFaint }]}>
                {formatBytes(file.size, language)}
              </Text>
            </View>
          </View>
        ) : null}
        <FilePicker
          label={file ? t("form.changeFile") : t("form.chooseFile")}
          onPick={pick}
          unavailable={t("form.webOnly")}
        />
      </Card>
      <Card>
        <Field
          label={t("form.docTitle")}
          value={title}
          onChangeText={setTitle}
          placeholder={t("form.docTitlePlaceholder")}
        />
        <Field label={t("form.sender")} value={senderName} onChangeText={setSenderName} />
        <Field
          label={t("form.signer")}
          value={signerName}
          onChangeText={setSignerName}
          placeholder={t("form.signerPlaceholder")}
        />
        <Field
          label={t("form.signerEmail")}
          value={signerEmail}
          onChangeText={setSignerEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Field
          label={t("form.message")}
          value={message}
          onChangeText={setMessage}
          placeholder={t("form.messagePlaceholder")}
          multiline
        />
        <DateField
          label={t("form.expires")}
          value={expiresOn}
          onChange={setExpiresOn}
          fallback={addDays(today, DEFAULT_DAYS)}
          emptyLabel={t("form.expires")}
          chooseLabel={t("form.send")}
          cancelLabel={t("form.cancel")}
          shortcuts={[
            { label: t("form.in7"), value: addDays(today, 7) },
            { label: t("form.in14"), value: addDays(today, 14) },
            { label: t("form.in30"), value: addDays(today, 30) },
          ]}
        />
      </Card>
      {errors.map((e) => (
        <Notice key={e} tone="error" text={t(e)} />
      ))}
      <Button
        label={create.isPending ? t("form.sending") : t("form.send")}
        loading={create.isPending}
        onPress={submit}
      />
      <Button variant="ghost" label={t("form.cancel")} onPress={() => router.back()} />
    </Screen>
  );
}
