/**
 * Paramètres du portail (Ra Racine) : pseudo, apps activées, langue et
 * déconnexion. Le pseudo est celui du compte, le même dans toutes les apps.
 */
import { RA_APPS } from "@ra/apps";
import { useSession } from "@ra/auth";
import {
  Button,
  Card,
  Field,
  Kicker,
  Notice,
  type Palette,
  StatusPill,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import { router } from "expo-router";
import { ArrowLeft, LogOut } from "lucide-react-native";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMyApps } from "@/features/apps/api";
import { useDisplayName, useSetDisplayName } from "@/features/apps/display-name";
import { backdrop } from "@/lib/backdrop";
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

export default function SettingsScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const email = useSession().session?.user.email ?? "";
  const mine = useMyApps().data ?? [];
  const [lang, setLang] = useState(currentLanguage());
  const apps = RA_APPS.filter((a) => a.id !== "pilot" && a.status === "available");

  return (
    <SafeAreaView style={[s.safe, backdrop]}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.column}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
            accessibilityRole="button"
            accessibilityLabel={t("settings.back")}
            style={s.back}
            hitSlop={12}
          >
            <ArrowLeft size={18} color={c.text} strokeWidth={1.75} />
            <Text style={s.backText}>{t("home.settings")}</Text>
          </Pressable>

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
                <StatusPill
                  label={
                    mine.includes(app.id) ? t("settings.activated") : t("settings.notActivated")
                  }
                  tone={mine.includes(app.id) ? "ok" : "neutral"}
                />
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
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    scroll: { flexGrow: 1, padding: space.lg },
    column: { width: "100%", maxWidth: 560, alignSelf: "center", gap: space.lg },
    back: { flexDirection: "row", alignItems: "center", gap: space.sm },
    backText: { ...textStyles.label, color: c.text },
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
