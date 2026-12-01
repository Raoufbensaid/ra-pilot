/**
 * Fenêtre « Activer Ra … ? » : la personne confirme son identité (code reçu
 * par e-mail ou mot de passe) avant que l'app soit activée. La base le vérifie
 * aussi : sans authentification récente, l'activation est refusée.
 */
import type { RaApp } from "@ra/apps";
import { ReauthForm, useSession } from "@ra/auth";
import { type Palette, radius, shadow, space, Text, textStyles, useTheme } from "@ra/ui";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useActivateVerified } from "./api";
import { AppIcon } from "./app-cards";

interface ActivateDialogProps {
  /** App à activer ; null ferme la fenêtre. */
  app: RaApp | null;
  onClose: () => void;
  /** Appelé une fois l'app activée. */
  onActivated?: (app: RaApp) => void;
}

export function ActivateDialog({ app, onClose, onActivated }: ActivateDialogProps) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const email = useSession().session?.user.email ?? "";
  const activate = useActivateVerified();

  return (
    <Modal visible={app !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel={t("auth.activation.cancel")}
        />
        {app ? (
          <ScrollView
            style={s.scroll}
            contentContainerStyle={s.center}
            keyboardShouldPersistTaps="handled"
          >
            <View style={s.card}>
              <View style={s.header}>
                <AppIcon app={app} />
                <Text style={s.title} accessibilityRole="header">
                  {t("settings.activateTitle", { name: app.name })}
                </Text>
              </View>
              <Text style={s.body}>{t("auth.activation.body", { app: app.name })}</Text>
              <ReauthForm
                email={email}
                onCancel={onClose}
                onVerified={async () => {
                  const ok = await activate(app);
                  if (ok) {
                    onClose();
                    onActivated?.(app);
                  }
                  return ok;
                }}
              />
            </View>
          </ScrollView>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    overlay: { flex: 1, backgroundColor: "rgba(22, 25, 34, 0.45)" },
    scroll: { flex: 1 },
    center: { flexGrow: 1, justifyContent: "center", padding: space.lg },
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
    header: { flexDirection: "row", alignItems: "center", gap: space.md },
    title: { ...textStyles.title, color: c.text, flexShrink: 1 },
    body: { ...textStyles.body, color: c.textSecondary },
  });
