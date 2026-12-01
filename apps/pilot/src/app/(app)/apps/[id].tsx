import { findApp } from "@ra/apps";
import { Button, Notice, type Palette, space, Text, textStyles, useTheme } from "@ra/ui";
import { Redirect, useLocalSearchParams } from "expo-router";
import { ExternalLink, Plus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { openApp } from "@/features/apps/api";
import { AppIcon, AvailableAppCard } from "@/features/apps/app-cards";
import { usePortal } from "@/features/dashboard/all";
import { openAppPath } from "@/features/dashboard/links";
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
import { Page } from "@/features/shell/page";
import { language } from "@/i18n";

/**
 * Page d'une app dans le portail : son en-tête, de quoi l'ouvrir, ses éléments
 * « À traiter » et tous ses chiffres.
 */
export default function AppPage() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const { id } = useLocalSearchParams<{ id: string }>();
  const app = findApp(String(id));
  const p = usePortal();

  if (!app || app.id === "pilot" || app.status !== "available") return <Redirect href="/" />;

  const on = p.has(app.id);
  const q = { budget: p.budget, devis: p.devis, crm: p.crm, sign: p.sign }[app.id];
  const action = app.quickAction;

  return (
    <Page>
      <View style={s.header}>
        <AppIcon app={app} size={48} />
        <View style={s.flex}>
          <Text style={s.display} accessibilityRole="header">
            {app.name}
          </Text>
          <Text style={s.tagline}>{app.tagline[language]}</Text>
        </View>
      </View>

      {p.mine.isPending ? <ActivityIndicator color={c.accent} /> : null}
      {p.mine.isSuccess && !on ? <AvailableAppCard app={app} /> : null}

      {on ? (
        <>
          <View style={s.buttons}>
            <View style={s.button}>
              <Button
                label={t("home.open", { name: app.name })}
                icon={<ExternalLink size={16} color={c.onPrimary} strokeWidth={1.75} />}
                onPress={() => void openApp(app)}
              />
            </View>
            {action ? (
              <View style={s.button}>
                <Button
                  variant="secondary"
                  label={action.label[language]}
                  icon={<Plus size={16} color={c.text} strokeWidth={1.75} />}
                  onPress={() => void openAppPath(app.id, action.path)}
                />
              </View>
            ) : null}
          </View>

          {q?.isLoading ? <ActivityIndicator color={c.accent} /> : null}
          {q?.isError ? <Notice tone="error" text={t("dashboard.loadError")} /> : null}

          {q?.data ? (
            <TodoCard
              budget={app.id === "budget" ? p.budget.data : undefined}
              devis={app.id === "devis" ? p.devis.data : undefined}
              crm={app.id === "crm" ? p.crm.data : undefined}
              sign={app.id === "sign" ? p.sign.data : undefined}
            />
          ) : null}

          {app.id === "budget" && p.budget.data ? (
            <>
              <Kpis data={p.budget.data} />
              <View style={s.pair}>
                <TrendCard digest={p.budget.data.digest} />
                <CategoriesCard digest={p.budget.data.digest} />
              </View>
              <InsightCard digest={p.budget.data.digest} />
            </>
          ) : null}
          {app.id === "devis" && p.devis.data ? <DevisKpis data={p.devis.data} /> : null}
          {app.id === "crm" && p.crm.data ? <CrmKpis data={p.crm.data} /> : null}
          {app.id === "sign" && p.sign.data ? <SignKpis data={p.sign.data} /> : null}
        </>
      ) : null}
    </Page>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    header: { flexDirection: "row", alignItems: "center", gap: space.md },
    display: { ...textStyles.display, color: c.text },
    tagline: { ...textStyles.body, color: c.textSecondary },
    buttons: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
    button: { flexGrow: 1, flexBasis: 220 },
    pair: { flexDirection: "row", flexWrap: "wrap", gap: space.lg },
  });
