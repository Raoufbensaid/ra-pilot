import { Kicker, Notice, type Palette, space, Text, textStyles, useTheme } from "@ra/ui";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { AvailableAppCard, SoonList } from "@/features/apps/app-cards";
import { useDisplayName } from "@/features/apps/display-name";
import { usePortal } from "@/features/dashboard/all";
import { AppTiles, BudgetHero, QuickActions } from "@/features/dashboard/home";
import { TodoCard } from "@/features/dashboard/sections";
import { Page } from "@/features/shell/page";
import { language } from "@/i18n";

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
 * Accueil du portail : le bonjour, les actions rapides, le grand bloc Ra Budget
 * avec « À traiter » à côté, puis une tuile par app. Le détail de chaque app
 * est sur sa page (menu de gauche).
 */
export default function Home() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const name = useDisplayName().data;
  const p = usePortal();
  const active = p.groups.active;

  return (
    <Page>
      <View>
        <Kicker>{t("dashboard.kicker", { date: today() })}</Kicker>
        <Text style={s.display} accessibilityRole="header">
          {name ? t("home.hello", { name }) : t("home.helloAnonymous")}
        </Text>
      </View>

      {p.loading ? <ActivityIndicator color={c.accent} /> : null}
      {p.mine.isError ? <Notice tone="error" text={t("home.loadError")} /> : null}
      {p.dataError ? <Notice tone="error" text={t("dashboard.loadError")} /> : null}

      <QuickActions apps={active} />

      {p.todoReady || p.budget.data ? (
        <View style={s.row}>
          {p.budget.data ? <BudgetHero data={p.budget.data} /> : null}
          {p.todoReady ? (
            <TodoCard
              style={s.todo}
              budget={p.budget.data}
              devis={p.devis.data}
              crm={p.crm.data}
              sign={p.sign.data}
            />
          ) : null}
        </View>
      ) : null}

      {active.length > 0 ? (
        <AppTiles
          apps={active}
          budget={p.budget.data}
          devis={p.devis.data}
          crm={p.crm.data}
          sign={p.sign.data}
        />
      ) : null}

      {p.mine.isSuccess && active.length === 0 ? (
        <Text style={s.hint}>{t("home.noApp")}</Text>
      ) : null}

      {p.groups.available.length > 0 ? <Kicker>{t("home.available")}</Kicker> : null}
      {p.groups.available.length > 0 ? (
        <View style={s.cards}>
          {p.groups.available.map((app) => (
            <View key={app.id} style={s.cardCell}>
              <AvailableAppCard app={app} />
            </View>
          ))}
        </View>
      ) : null}

      {p.groups.soon.length > 0 ? (
        <>
          <Kicker>{t("home.soon")}</Kicker>
          <SoonList apps={p.groups.soon} />
        </>
      ) : null}
    </Page>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    display: { ...textStyles.display, color: c.text, marginTop: space.xs },
    hint: { ...textStyles.body, color: c.textMuted },
    row: { flexDirection: "row", flexWrap: "wrap", gap: space.lg, alignItems: "stretch" },
    todo: { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0 },
    cards: { flexDirection: "row", flexWrap: "wrap", gap: space.lg },
    cardCell: { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0 },
  });
