/** Page d'attente de Ra Devis : l'app arrive bientôt dans Ra Pilot. */
import { findApp } from "@ra/apps";
import {
  BrandMark,
  Button,
  Card,
  Kicker,
  type Palette,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import * as Linking from "expo-linking";
import { useTranslation } from "react-i18next";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { language } from "@/i18n";
import { supabase } from "@/lib/supabase";

const app = findApp("devis");
const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? "https://ra-budget.pages.dev";

function openPilot() {
  if (Platform.OS === "web") window.location.assign("/");
  else void Linking.openURL(`${SITE_URL}/`);
}

export default function ComingSoon() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  return (
    <SafeAreaView style={s.safe}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.column}>
          <BrandMark name={app?.name ?? "Ra Devis"} />
          <View>
            <Kicker>{t("soon.kicker")}</Kicker>
            <Text style={s.display} accessibilityRole="header">
              {app?.name ?? "Ra Devis"}
            </Text>
            <Text style={[s.display, { color: c.textFaint }]}>{t("soon.title")}</Text>
          </View>
          <Card tone="accent">
            <Text style={s.tagline}>{app?.tagline[language]}</Text>
            <Text style={s.body}>{t("soon.body")}</Text>
          </Card>
          <Button label={t("soon.back")} onPress={openPilot} />
          <Button
            variant="ghost"
            label={t("soon.signOut")}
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
    display: { ...textStyles.display, color: c.text, marginTop: space.xs },
    tagline: { ...textStyles.label, color: c.onAccentSoft },
    body: { ...textStyles.body, color: c.onAccentSoft },
  });
