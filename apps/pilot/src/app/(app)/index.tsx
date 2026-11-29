import { groupApps, RA_APPS } from "@ra/apps";
import { BrandMark, Kicker, Notice, type Palette, space, Text, textStyles, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { Settings } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMyApps } from "@/features/apps/api";
import { ActiveAppCard, AvailableAppCard, SoonList } from "@/features/apps/app-cards";
import { useDisplayName } from "@/features/apps/display-name";
import { backdrop } from "@/lib/backdrop";

/** Accueil du portail : tes apps, celles à activer et celles à venir. */
export default function Home() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const mine = useMyApps();
  const name = useDisplayName().data;
  const groups = groupApps(RA_APPS, mine.data ?? []);

  return (
    <SafeAreaView style={[s.safe, backdrop]}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.column}>
          <View style={s.top}>
            <BrandMark name="Ra Pilot" />
            <Pressable
              onPress={() => router.push("/settings")}
              accessibilityRole="button"
              accessibilityLabel={t("home.settings")}
              hitSlop={12}
            >
              <Settings size={22} color={c.textSecondary} strokeWidth={1.75} />
            </Pressable>
          </View>

          <View>
            <Kicker>{t("home.kicker")}</Kicker>
            <Text style={s.display} accessibilityRole="header">
              {name ? t("home.hello", { name }) : t("home.helloAnonymous")}
            </Text>
            <Text style={[s.display, { color: c.textFaint }]}>{t("home.yourApps")}</Text>
          </View>

          {mine.isPending ? <ActivityIndicator color={c.accent} /> : null}
          {mine.isError ? <Notice tone="error" text={t("home.loadError")} /> : null}

          {groups.active.map((app) => (
            <ActiveAppCard key={app.id} app={app} />
          ))}
          {mine.isSuccess && groups.active.length === 0 ? (
            <Text style={s.hint}>{t("home.noApp")}</Text>
          ) : null}

          {groups.available.length > 0 ? <Kicker>{t("home.available")}</Kicker> : null}
          {groups.available.map((app) => (
            <AvailableAppCard key={app.id} app={app} />
          ))}

          {groups.soon.length > 0 ? <Kicker>{t("home.soon")}</Kicker> : null}
          {groups.soon.length > 0 ? <SoonList apps={groups.soon} /> : null}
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
    top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    display: { ...textStyles.display, color: c.text, marginTop: space.xs },
    hint: { ...textStyles.body, color: c.textMuted },
  });
