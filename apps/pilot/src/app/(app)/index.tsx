import { groupApps, RA_APPS } from "@ra/apps";
import { BrandMark, Kicker, Notice, type Palette, space, Text, textStyles, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { Settings } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMyApps } from "@/features/apps/api";
import { AppShortcuts, AvailableAppCard, SoonList } from "@/features/apps/app-cards";
import { useDisplayName } from "@/features/apps/display-name";
import { useDashboard } from "@/features/dashboard/api";
import { useCrmDashboard } from "@/features/dashboard/crm";
import { useDevisDashboard } from "@/features/dashboard/devis";
import {
  CategoriesCard,
  CrmKpis,
  DevisKpis,
  InsightCard,
  Kpis,
  SignKpis,
  TodoCard,
  TrendCard,
} from "@/features/dashboard/sections";
import { useSignDashboard } from "@/features/dashboard/sign";
import { language } from "@/i18n";
import { backdrop } from "@/lib/backdrop";

/** « lundi 30 novembre » → « Lundi 30 novembre ». */
function today(): string {
  const text = new Date().toLocaleDateString(language, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Accueil du portail : le tableau de bord. Ce qui t'attend d'abord, puis tes
 * chiffres, puis tes apps. Chaque app apporte ses actions et ses chiffres ;
 * aujourd'hui, seule Ra Budget en a.
 */
export default function Home() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const mine = useMyApps();
  const name = useDisplayName().data;
  // Tant que tes apps ne sont pas connues, aucune section d'apps ne s'affiche.
  const groups = mine.isSuccess
    ? groupApps(RA_APPS, mine.data)
    : { active: [], available: [], soon: [] };
  const hasBudget = groups.active.some((app) => app.id === "budget");
  const hasDevis = groups.active.some((app) => app.id === "devis");
  const dashboard = useDashboard(hasBudget);
  const hasCrm = groups.active.some((app) => app.id === "crm");
  const hasSign = groups.active.some((app) => app.id === "sign");
  const devis = useDevisDashboard(hasDevis);
  const crm = useCrmDashboard(hasCrm);
  const sign = useSignDashboard(hasSign);
  const data = dashboard.data;
  const hasFigures = hasBudget || hasDevis || hasCrm || hasSign;
  // « À traiter » attend la réponse de chaque app active, pour ne pas changer
  // d'ordre en cours de route ; une app en panne n'empêche pas les autres.
  const settled = (on: boolean, q: { data?: unknown; isError: boolean }) =>
    !on || q.data !== undefined || q.isError;
  const todoReady =
    hasFigures &&
    settled(hasBudget, dashboard) &&
    settled(hasDevis, devis) &&
    settled(hasCrm, crm) &&
    settled(hasSign, sign);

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
            <Kicker>{t("dashboard.kicker", { date: today() })}</Kicker>
            <Text style={s.display} accessibilityRole="header">
              {name ? t("home.hello", { name }) : t("home.helloAnonymous")}
            </Text>
            <Text style={[s.display, { color: c.textFaint }]}>
              {hasFigures ? t("dashboard.figures") : t("home.yourApps")}
            </Text>
          </View>

          {mine.isPending ||
          dashboard.isLoading ||
          devis.isLoading ||
          crm.isLoading ||
          sign.isLoading ? (
            <ActivityIndicator color={c.accent} />
          ) : null}
          {mine.isError ? <Notice tone="error" text={t("home.loadError")} /> : null}
          {dashboard.isError || devis.isError || crm.isError || sign.isError ? (
            <Notice tone="error" text={t("dashboard.loadError")} />
          ) : null}

          {todoReady ? (
            <TodoCard budget={data} devis={devis.data} crm={crm.data} sign={sign.data} />
          ) : null}
          {data ? (
            <>
              <Kpis data={data} />
              <View style={s.pair}>
                <TrendCard digest={data.digest} />
                <CategoriesCard digest={data.digest} />
              </View>
              <InsightCard digest={data.digest} />
            </>
          ) : null}
          {devis.data ? <DevisKpis data={devis.data} /> : null}
          {crm.data ? <CrmKpis data={crm.data} /> : null}
          {sign.data ? <SignKpis data={sign.data} /> : null}

          {mine.isSuccess && groups.active.length === 0 ? (
            <Text style={s.hint}>{t("home.noApp")}</Text>
          ) : null}

          {groups.active.length > 0 ? (
            <View style={s.section}>
              <Text style={s.sectionTitle}>{t("dashboard.yourApps")}</Text>
              <AppShortcuts active={groups.active} soon={groups.soon} />
            </View>
          ) : null}

          {groups.available.length > 0 ? <Kicker>{t("home.available")}</Kicker> : null}
          {groups.available.map((app) => (
            <AvailableAppCard key={app.id} app={app} />
          ))}

          {mine.isSuccess && groups.active.length === 0 && groups.soon.length > 0 ? (
            <>
              <Kicker>{t("home.soon")}</Kicker>
              <SoonList apps={groups.soon} />
            </>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    scroll: { flexGrow: 1, padding: space.lg },
    column: { width: "100%", maxWidth: 720, alignSelf: "center", gap: space.lg },
    top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    display: { ...textStyles.display, color: c.text, marginTop: space.xs },
    hint: { ...textStyles.body, color: c.textMuted },
    pair: { flexDirection: "row", flexWrap: "wrap", gap: space.lg },
    section: { gap: space.sm },
    sectionTitle: { ...textStyles.kicker, color: c.textSecondary },
  });
