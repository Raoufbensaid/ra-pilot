/** Suivi d'une demande : statut, lien de signature, PDF, certificat, annulation. */
import { formatBytes, requestState, shortHash } from "@ra/sign-core";
import { Button, Card, confirm, Notice, Text, textStyles, useTheme } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";
import {
  ownerPdfUrl,
  type SignRequest,
  signLink,
  useCancelRequest,
  useDeleteRequest,
  useRenewLink,
  useRequests,
} from "@/features/api";
import { printCertificate } from "@/features/certificate";
import { copyText, openUrl, shareText } from "@/features/share";
import { SignatureView } from "@/features/signature-pad";
import { BackLink, listStyles, Pill, Screen, stateColors, styles } from "@/features/ui";
import { language } from "@/i18n";
import { formatDate, todayIso } from "@/lib/format";

export default function RequestScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const l = listStyles(c);
  const { id, token } = useLocalSearchParams<{ id: string; token?: string }>();
  const requests = useRequests();
  const renew = useRenewLink();
  const cancel = useCancelRequest();
  const remove = useDeleteRequest();
  const [link, setLink] = useState<string | null>(token ? signLink(token) : null);
  const [created] = useState(Boolean(token));
  const [notice, setNotice] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  const r = requests.data?.find((x) => x.id === id);
  if (requests.isPending) {
    return (
      <Screen>
        <ActivityIndicator color={c.accent} />
      </Screen>
    );
  }
  if (!r) {
    return (
      <Screen>
        <BackLink label={t("request.back")} href="/" />
        <Notice tone="error" text={t("request.notFound")} />
      </Screen>
    );
  }

  const state = requestState(r.status, r.expiresOn, todayIso());
  const fail = () => setNotice({ tone: "error", text: t("request.error") });
  const date = (iso: string) => formatDate(iso.slice(0, 10), language);

  const copy = async () => {
    if (link && (await copyText(link))) setNotice({ tone: "info", text: t("request.copied") });
  };

  const certificate = (x: SignRequest) => {
    if (!x.signedAt || !x.signedName || !x.signaturePath) return;
    printCertificate(
      {
        title: x.title,
        fileName: x.fileName,
        fileSize: x.fileSize,
        fileSha256: x.fileSha256,
        storageEtag: x.storageEtag,
        senderName: x.senderName,
        sentAt: x.sentAt,
        signedName: x.signedName,
        signedAt: x.signedAt,
        signaturePath: x.signaturePath,
        signerIp: x.signerIp,
        signerAgent: x.signerAgent,
      },
      t,
    );
  };

  return (
    <Screen>
      <BackLink label={t("request.back")} href="/" />
      <View style={{ gap: 6 }}>
        <Text style={s.title} accessibilityRole="header">
          {r.title}
        </Text>
        <Pill label={t(`state.${state}`)} colors={stateColors(c, state)} />
      </View>

      {link ? (
        <Card tone="accent">
          {created ? (
            <Text style={[textStyles.body, { color: c.onAccentSoft }]}>{t("request.created")}</Text>
          ) : null}
          <Text style={[textStyles.kicker, { color: c.onAccentSoft }]}>{t("request.link")}</Text>
          <Text style={[textStyles.body, { fontSize: 14, color: c.onAccentSoft }]} selectable>
            {link}
          </Text>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            <View style={{ flexGrow: 1 }}>
              <Button variant="secondary" label={t("request.copy")} onPress={() => void copy()} />
            </View>
            <View style={{ flexGrow: 1 }}>
              <Button
                variant="secondary"
                label={t("request.share")}
                onPress={() => void shareText(t("request.shareMessage", { title: r.title, link }))}
              />
            </View>
          </View>
        </Card>
      ) : null}
      {notice ? <Notice tone={notice.tone} text={notice.text} /> : null}

      <Card>
        <Text style={s.fieldLabel}>{t("request.signer")}</Text>
        <Text style={l.body}>
          {r.signerName}
          {r.signerEmail ? ` · ${r.signerEmail}` : ""}
        </Text>
        <Text style={s.fieldLabel}>{t("request.document")}</Text>
        <Text style={l.body}>
          {r.fileName} · {formatBytes(r.fileSize, language)}
        </Text>
        <Text style={l.meta}>
          {t("request.fingerprint")} : {shortHash(r.fileSha256)}
        </Text>
        <Text style={l.meta}>{t("request.sentOn", { date: date(r.sentAt) })}</Text>
        {state === "sent" || state === "expired" ? (
          <Text style={l.meta}>{t("request.expiresOn", { date: date(r.expiresOn) })}</Text>
        ) : null}
        {r.status === "signed" && r.signedAt ? (
          <Text style={l.body}>
            {t("request.signedBy", { name: r.signedName ?? "", date: date(r.signedAt) })}
          </Text>
        ) : null}
        {r.status === "signed" && r.signaturePath ? <SignatureView path={r.signaturePath} /> : null}
        {r.status === "declined" && r.declinedAt ? (
          <Text style={l.body}>{t("request.declinedOn", { date: date(r.declinedAt) })}</Text>
        ) : null}
        {r.declineReason ? (
          <Text style={l.body}>{t("request.reason", { reason: r.declineReason })}</Text>
        ) : null}
        {r.status === "canceled" && r.canceledAt ? (
          <Text style={l.meta}>{t("request.canceledOn", { date: date(r.canceledAt) })}</Text>
        ) : null}
      </Card>

      <Button
        variant="secondary"
        label={t("request.openPdf")}
        onPress={() => void ownerPdfUrl(r.filePath).then(openUrl).catch(fail)}
      />
      {r.status === "signed" ? (
        <Button label={t("request.certificate")} onPress={() => certificate(r)} />
      ) : null}
      {r.status === "sent" && !link ? (
        <View style={{ gap: 6 }}>
          <Text style={l.meta}>{t("request.renewHint")}</Text>
          <Button
            variant="secondary"
            label={t("request.renew")}
            loading={renew.isPending}
            onPress={() =>
              renew.mutate(r, {
                onSuccess: (newToken) => {
                  setNotice(null);
                  setLink(signLink(newToken));
                },
                onError: fail,
              })
            }
          />
        </View>
      ) : null}
      {r.status === "sent" ? (
        <Button
          variant="secondary"
          label={t("request.cancelRequest")}
          onPress={() =>
            confirm(t("request.cancelConfirm"), t("request.cancelRequest"), t("request.no"), () =>
              cancel.mutate(r.id, { onSuccess: () => setLink(null), onError: fail }),
            )
          }
        />
      ) : null}
      <Button
        variant="danger"
        label={t("request.delete")}
        onPress={() =>
          confirm(t("request.deleteConfirm"), t("request.delete"), t("request.no"), () =>
            remove.mutate(r.id, { onSuccess: () => router.replace("/"), onError: fail }),
          )
        }
      />
    </Screen>
  );
}
