/**
 * Page de signature, sans compte : la personne lit le PDF, confirme l'avoir lu,
 * écrit son nom, dessine sa signature et signe ; ou elle refuse.
 */
import { formatBytes, shortHash } from "@ra/sign-core";
import { Button, Card, confirm, Field, Notice, Text, textStyles, useTheme } from "@ra/ui";
import { useLocalSearchParams } from "expo-router";
import { Check } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { errorCode } from "@/features/api";
import { printCertificate } from "@/features/certificate";
import { PdfFrame } from "@/features/pdf-frame";
import { openUrl } from "@/features/share";
import { SignaturePad, SignatureView } from "@/features/signature-pad";
import { listStyles, Pill, Screen, stateColors, styles } from "@/features/ui";
import { language } from "@/i18n";
import { formatDate } from "@/lib/format";
import { supabase } from "@/lib/supabase";

interface PublicRequest {
  state: "invalid" | "sent" | "signed" | "declined" | "canceled" | "expired";
  title: string;
  message: string;
  sender_name: string;
  signer_name: string;
  file_name: string;
  file_size: number;
  file_sha256: string;
  storage_etag: string;
  file_url: string | null;
  sent_at: string;
  expires_on: string;
  signed_at: string | null;
  signed_name: string | null;
  signature_path: string | null;
  signer_ip: string | null;
  declined_at: string | null;
  decline_reason: string | null;
}

export default function SignPage() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const l = listStyles(c);
  const { token } = useLocalSearchParams<{ token: string }>();
  const [req, setReq] = useState<PublicRequest | null>(null);
  const [failed, setFailed] = useState(false);
  const [consent, setConsent] = useState(false);
  const [name, setName] = useState("");
  const [signature, setSignature] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc("token_view_request", { p_token: token ?? "" });
    if (e) setFailed(true);
    else setReq(data as PublicRequest);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (req?.signer_name && !name) setName(req.signer_name);
  }, [req?.signer_name, name]);

  const answer = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc(fn, { p_token: token ?? "", ...args });
    setBusy(false);
    if (e) {
      const code = errorCode(e) ?? "";
      if (["consent_required", "name_required", "signature_required"].includes(code)) {
        setError(t(`public.errors.${code}`));
      } else if (["already_answered", "expired", "invalid_token"].includes(code)) {
        await load();
      } else setError(t("public.errors.generic"));
      return;
    }
    setReq(data as PublicRequest);
  };

  const sign = () => {
    if (!consent) return setError(t("public.errors.consent_required"));
    if (name.trim() === "") return setError(t("public.errors.name_required"));
    if (signature === "") return setError(t("public.errors.signature_required"));
    void answer("token_sign_request", { p_name: name, p_signature: signature, p_consent: true });
  };

  if (!req && !failed) {
    return (
      <Screen>
        <ActivityIndicator color={c.accent} />
        <Text style={l.muted}>{t("public.loading")}</Text>
      </Screen>
    );
  }
  if (failed || !req || req.state === "invalid") {
    return (
      <Screen>
        <Notice tone="error" text={t("public.invalid")} />
      </Screen>
    );
  }

  const stateMessage =
    req.state === "expired"
      ? t("public.expired")
      : req.state === "canceled"
        ? t("public.canceled")
        : req.state === "declined"
          ? t("public.declined")
          : null;

  return (
    <Screen>
      <View style={{ gap: 6 }}>
        <Text style={s.kicker}>{t("public.asks", { sender: req.sender_name })}</Text>
        <Text style={s.title} accessibilityRole="header">
          {req.title}
        </Text>
        {req.state !== "sent" ? (
          <Pill label={t(`state.${req.state}`)} colors={stateColors(c, req.state)} />
        ) : null}
      </View>
      {req.message ? (
        <Card>
          <Text style={l.body}>{req.message}</Text>
        </Card>
      ) : null}
      {stateMessage ? (
        <Notice tone={req.state === "declined" ? "info" : "error"} text={stateMessage} />
      ) : null}

      <Card>
        <Text style={l.name}>{req.file_name}</Text>
        <Text style={l.meta}>
          {formatBytes(req.file_size, language)} · SHA-256 {shortHash(req.file_sha256)}
        </Text>
        {req.file_url ? (
          <>
            <Button
              variant="secondary"
              label={t("public.open")}
              onPress={() => openUrl(req.file_url ?? "")}
            />
            <PdfFrame url={req.file_url} title={req.file_name} />
          </>
        ) : null}
      </Card>

      {req.state === "signed" && req.signed_at && req.signed_name && req.signature_path ? (
        <Card tone="accent">
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <Check size={20} color={c.onAccentSoft} strokeWidth={2} />
            <Text style={[textStyles.label, { color: c.onAccentSoft }]}>{t("public.signed")}</Text>
          </View>
          <SignatureView path={req.signature_path} />
          <Text style={[textStyles.meta, { color: c.onAccentSoft }]}>
            {req.signed_name} · {formatDate(req.signed_at.slice(0, 10), language)}
          </Text>
          <Button
            variant="secondary"
            label={t("request.certificate")}
            onPress={() =>
              printCertificate(
                {
                  title: req.title,
                  fileName: req.file_name,
                  fileSize: req.file_size,
                  fileSha256: req.file_sha256,
                  storageEtag: req.storage_etag,
                  senderName: req.sender_name,
                  sentAt: req.sent_at,
                  signedName: req.signed_name ?? "",
                  signedAt: req.signed_at ?? "",
                  signaturePath: req.signature_path ?? "",
                  signerIp: req.signer_ip,
                  signerAgent: null,
                },
                t,
              )
            }
          />
        </Card>
      ) : null}

      {req.state === "sent" ? (
        <Card>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consent }}
            onPress={() => {
              setConsent((v) => !v);
              setError(null);
            }}
            style={{ flexDirection: "row", gap: 10, alignItems: "center" }}
          >
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 7,
                borderWidth: 1.5,
                borderColor: consent ? c.accent : c.border,
                backgroundColor: consent ? c.accentSoft : c.surface,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {consent ? <Check size={15} color={c.onAccentSoft} strokeWidth={2.5} /> : null}
            </View>
            <Text style={[l.body, { flex: 1 }]}>{t("public.consent")}</Text>
          </Pressable>
          <Field
            label={t("public.name")}
            value={name}
            onChangeText={(v) => {
              setName(v);
              setError(null);
            }}
            placeholder={t("public.namePlaceholder")}
          />
          <SignaturePad
            label={t("public.draw")}
            clearLabel={t("public.clear")}
            onChange={(p) => {
              setSignature(p);
              setError(null);
            }}
          />
          {error ? <Notice tone="error" text={error} /> : null}
          <Button label={t("public.sign")} loading={busy} onPress={sign} />
          <Field
            label={t("public.declineReason")}
            value={reason}
            onChangeText={setReason}
            multiline
          />
          <Button
            variant="ghost"
            label={t("public.decline")}
            onPress={() =>
              confirm(
                t("public.declineConfirm"),
                t("public.decline"),
                t("request.no"),
                () => void answer("token_decline_request", { p_reason: reason }),
              )
            }
          />
        </Card>
      ) : null}

      <Text style={[l.meta, { textAlign: "center" }]}>{t("public.poweredBy")}</Text>
    </Screen>
  );
}
