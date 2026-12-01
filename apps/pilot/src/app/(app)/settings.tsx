/**
 * Paramètres du portail (Ra Racine) : pseudo, apps activées, langue et
 * déconnexion. Le pseudo est celui du compte, le même dans toutes les apps.
 */
import { RA_APPS, type RaApp } from "@ra/apps";
import { useSession } from "@ra/auth";
import {
  Button,
  Card,
  Field,
  Kicker,
  Notice,
  type Palette,
  StatusPill,
  shadow,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import { LogOut } from "lucide-react-native";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { ActivateDialog } from "@/features/apps/activate-dialog";
import { useMyApps } from "@/features/apps/api";
import { useDisplayName, useSetDisplayName } from "@/features/apps/display-name";
import { Page } from "@/features/shell/page";
import { chooseLanguage, currentLanguage } from "@/lib/language";
import { supabase } from "@/lib/supabase";

function DisplayName() {
  const { t } = useTranslation();
  const current = useDisplayName();
  const save = useSetDisplayName();
  const [name, setName] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (current.data !== undefined) setName(current.data);
  }, [current.data]);

  const clean = name.trim();
  const changed = clean.length > 0 && clean !== (current.data ?? "");
  const submit = () => {
    if (!changed) return;
    setSaved(false);
    save.mutate(clean, { onSuccess: () => setSaved(true) });
  };

  return (
    <Card>
      <Field
        label={t("settings.displayName")}
        value={name}
        onChangeText={(v) => {
          setName(v);
          setSaved(false);
        }}
        placeholder={t("settings.displayNamePlaceholder")}
        maxLength={60}
        autoCapitalize="words"
        onSubmitEditing={submit}
      />
      {save.isError ? <Notice tone="error" text={t("settings.nameError")} /> : null}
      {saved ? <Notice text={t("settings.nameSaved")} /> : null}
      <Button
        variant="secondary"
        label={t("settings.saveName")}
        onPress={submit}
        disabled={!changed}
        loading={save.isPending}
      />
    </Card>
  );
}

/**
 * « Pas encore activée » : au survol, « Activer l'app ? » ; au clic, une
 * vérification d'identité (code ou mot de passe) avant d'activer l'app.
 */
function ActivatePill({ app }: { app: RaApp }) {
  const { t } = useTranslation();
  const c = useTheme();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setAsking(true)}
        accessibilityRole="button"
        accessibilityLabel={t("home.activate", { name: app.name })}
        accessibilityHint={t("settings.tapToActivate")}
      >
        {({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) =>
          hovered || pressed ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: c.primary,
                boxShadow: shadow.blockPrimary,
                transform: [{ translateY: pressed ? 1 : 0 }],
              }}
            >
              <Text style={{ ...textStyles.meta, fontSize: 12, color: c.onPrimary }}>
                {t("settings.activateHover")}
              </Text>
            </View>
          ) : (
            <StatusPill label={t("settings.notActivated")} tone="neutral" />
          )
        }
      </Pressable>
      <ActivateDialog app={asking ? app : null} onClose={() => setAsking(false)} />
    </>
  );
}

export default function SettingsScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const email = useSession().session?.user.email ?? "";
  const mine = useMyApps().data ?? [];
  const [lang, setLang] = useState(currentLanguage());
  const apps = RA_APPS.filter((a) => a.id !== "pilot" && a.status === "available");

  return (
    <Page narrow>
      <View>
        <Kicker>{t("settings.kicker")}</Kicker>
        <Text style={s.display} accessibilityRole="header">
          {t("settings.title")}
        </Text>
      </View>

      <DisplayName />

      <Card style={s.list}>
        <Text style={s.section}>{t("settings.apps")}</Text>
        {apps.map((app) => (
          <View key={app.id} style={s.row}>
            <Text style={s.rowText}>{app.name}</Text>
            {mine.includes(app.id) ? (
              <StatusPill label={t("settings.activated")} tone="ok" />
            ) : (
              <ActivatePill app={app} />
            )}
          </View>
        ))}
        <View style={s.row}>
          <Text style={s.rowText}>{t("settings.language")}</Text>
          <View style={s.langs}>
            {(["fr", "en"] as const).map((l) => (
              <Pressable
                key={l}
                onPress={() => {
                  setLang(l);
                  void chooseLanguage(l);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: lang === l }}
                style={[s.lang, lang === l && s.langOn]}
              >
                <Text style={[s.langText, lang === l && { color: c.onPrimary }]}>
                  {t(`languages.${l}`)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={s.row}>
          <Text style={s.rowText}>{t("settings.email")}</Text>
          <Text style={s.meta} numberOfLines={1}>
            {email}
          </Text>
        </View>
      </Card>

      <Button
        variant="danger"
        label={t("settings.signOut")}
        icon={<LogOut size={16} color={c.danger} strokeWidth={1.75} />}
        onPress={() => void supabase.auth.signOut()}
      />
    </Page>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    display: { ...textStyles.display, color: c.text, marginTop: space.xs },
    list: { gap: 0, paddingVertical: space.sm },
    section: { ...textStyles.kicker, color: c.textSecondary, paddingBottom: space.sm },
    row: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: space.md,
      paddingVertical: space.md,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
    rowText: { ...textStyles.body, color: c.text },
    meta: { ...textStyles.meta, color: c.textMuted, flexShrink: 1 },
    langs: { flexDirection: "row", gap: space.xs },
    lang: {
      paddingHorizontal: space.md,
      paddingVertical: space.xs,
      borderRadius: 999,
      backgroundColor: c.background,
    },
    langOn: { backgroundColor: c.primary },
    langText: { ...textStyles.meta, color: c.textSecondary },
  });
