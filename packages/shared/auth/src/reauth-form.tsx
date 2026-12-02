/**
 * Vérification d'identité avant d'activer une app : code reçu à l'adresse du
 * compte, ou mot de passe. L'adresse est celle du compte connecté et ne se
 * change pas ici ; la vérification renouvelle la session du même compte.
 */
import {
  Button,
  Field,
  Notice,
  type Palette,
  radius,
  shadow,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { authErrorMessage } from "./errors";
import { useSupabase } from "./session";

type Mode = "code" | "password";

interface ReauthFormProps {
  email: string;
  /** Appelé une fois l'identité vérifiée ; vrai si l'activation a réussi. */
  onVerified: () => Promise<boolean>;
  onCancel?: () => void;
}

export function ReauthForm({ email, onVerified, onCancel }: ReauthFormProps) {
  const { t } = useTranslation();
  const supabase = useSupabase();
  const c = useTheme();
  const s = styles(c);
  const [mode, setMode] = useState<Mode>("code");
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(authErrorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (!(await onVerified())) setError(t("auth.activation.failed"));
  };

  const sendCode = () =>
    run(async () => {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (error) throw error;
      setCode("");
      setCodeSent(true);
      setInfo(t("auth.codeSent", { email }));
    });

  const verifyCode = () =>
    run(async () => {
      const token = code.replace(/\s/g, "");
      if (!token) {
        setError(t("auth.errors.codeRequired"));
        return;
      }
      const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
      if (error) throw error;
      await finish();
    });

  const checkPassword = () =>
    run(async () => {
      if (!password) {
        setError(t("auth.errors.passwordRequired"));
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await finish();
    });

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setInfo(null);
  };

  return (
    <View style={s.form}>
      <View style={s.segment}>
        {(["code", "password"] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => switchMode(m)}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            style={[s.segmentItem, mode === m && s.segmentActive]}
          >
            <Text style={[s.segmentText, mode === m && s.segmentTextActive]}>
              {m === "code" ? t("auth.modeCode") : t("auth.modePassword")}
            </Text>
          </Pressable>
        ))}
      </View>

      {mode === "code" ? (
        codeSent ? (
          <>
            {info ? <Notice text={info} /> : null}
            <Field
              label={t("auth.code")}
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={10}
              autoFocus
              onSubmitEditing={verifyCode}
              style={s.codeInput}
            />
            {error ? <Notice tone="error" text={error} /> : null}
            <Button label={t("auth.activation.confirm")} onPress={verifyCode} loading={busy} />
            <Button variant="ghost" label={t("auth.resend")} onPress={sendCode} disabled={busy} />
          </>
        ) : (
          <>
            {error ? <Notice tone="error" text={error} /> : null}
            <Button
              label={t("auth.activation.sendCodeTo", { email })}
              onPress={sendCode}
              loading={busy}
            />
          </>
        )
      ) : (
        <>
          <Text style={s.email}>{email}</Text>
          <Field
            label={t("auth.password")}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            textContentType="password"
            autoComplete="current-password"
            autoCapitalize="none"
            autoFocus
            onSubmitEditing={checkPassword}
          />
          {error ? <Notice tone="error" text={error} /> : null}
          <Button label={t("auth.activation.confirm")} onPress={checkPassword} loading={busy} />
        </>
      )}

      {onCancel ? (
        <Button variant="ghost" label={t("auth.activation.cancel")} onPress={onCancel} />
      ) : null}
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    form: { gap: space.md },
    segment: {
      flexDirection: "row",
      backgroundColor: c.background,
      borderRadius: radius.pill,
      padding: space.xs,
    },
    segmentItem: {
      flex: 1,
      alignItems: "center",
      paddingVertical: space.sm,
      borderRadius: radius.pill,
    },
    segmentActive: { backgroundColor: c.surface, boxShadow: shadow.blockLow },
    segmentText: { ...textStyles.label, fontSize: 14, color: c.textSecondary },
    segmentTextActive: { color: c.text },
    email: { ...textStyles.meta, color: c.textSecondary },
    codeInput: { fontSize: 24, letterSpacing: 6, textAlign: "center", fontWeight: "500" },
  });
