/**
 * Porte d'entrée d'une app : à la première ouverture par un compte, l'app
 * s'active. Si la base demande une authentification récente, la personne
 * confirme son identité (code ou mot de passe) avant d'entrer. Les pages
 * publiques (liens de signature, de devis…) ne passent pas par ici.
 */
import {
  BrandMark,
  Button,
  Notice,
  type Palette,
  radius,
  shadow,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppActivation } from "./activation";
import { ReauthForm } from "./reauth-form";
import { useSession } from "./session";

interface ActivationGateProps {
  appId: string;
  appName: string;
  /** Vrai sur une page publique : on laisse passer sans rien vérifier. */
  bypass?: boolean;
  children: ReactNode;
}

export function ActivationGate({ appId, appName, bypass = false, children }: ActivationGateProps) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const session = useSession().session;
  const enabled = session !== null && !bypass;
  const { state, activate } = useAppActivation(appId, enabled);

  if (!enabled || state === "active") return <>{children}</>;

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <View style={s.card}>
          <BrandMark name={appName} />
          {state === "checking" ? (
            <View style={s.row}>
              <ActivityIndicator color={c.accent} />
              <Text style={s.body}>{t("auth.activation.checking")}</Text>
            </View>
          ) : state === "error" ? (
            <>
              <Notice tone="error" text={t("auth.activation.unreachable")} />
              <Button label={t("auth.activation.retry")} onPress={() => void activate()} />
            </>
          ) : (
            <>
              <Text style={s.title} accessibilityRole="header">
                {t("auth.activation.title", { app: appName })}
              </Text>
              <Text style={s.body}>{t("auth.activation.body", { app: appName })}</Text>
              <ReauthForm
                email={session?.user.email ?? ""}
                onVerified={async () => (await activate()) === "ok"}
              />
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    page: { flexGrow: 1, justifyContent: "center", padding: space.lg },
    card: {
      width: "100%",
      maxWidth: 440,
      alignSelf: "center",
      gap: space.lg,
      backgroundColor: c.surface,
      boxShadow: shadow.block,
      borderRadius: radius.lg,
      padding: space.xl,
    },
    title: { ...textStyles.title, color: c.text },
    body: { ...textStyles.body, color: c.textSecondary },
    row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  });
