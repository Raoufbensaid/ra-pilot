import {
  addDays,
  Badge,
  EmptyState,
  ErrorNotice,
  formatDate,
  formatMinutes,
  isoWeekStart,
  Kpi,
  KpiRow,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  todayIso,
  useOrg,
} from "@ra/kit";
import { space, Text, textStyles, useTheme } from "@ra/ui";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { useCompare } from "@/features/api";
import { language } from "@/i18n";

/** Heures prévues (planning publié) face aux heures pointées (Ra Time), par semaine. */
export default function Compare() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const [week, setWeek] = useState(isoWeekStart(addDays(todayIso(), -7)));
  const to = addDays(week, 6);
  const data = useCompare(week, to, can("manager"));
  const rows = data.data ?? [];
  const planned = rows.reduce((a, r) => a + r.planned_min, 0);
  const worked = rows.reduce((a, r) => a + r.worked_min, 0);

  if (!can("manager")) {
    return (
      <Page narrow>
        <PageHeader title={t("compare.title")} />
        <EmptyState title={t("kit.needRole", { role: t("kit.roleManager") })} />
      </Page>
    );
  }

  return (
    <Page narrow>
      <PageHeader title={t("compare.title")} subtitle={t("compare.subtitle")} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("board.prev")}
          onPress={() => setWeek(addDays(week, -7))}
          hitSlop={8}
        >
          <ChevronLeft size={22} color={c.text} strokeWidth={1.75} />
        </Pressable>
        <Text style={[textStyles.label, { color: c.text, flex: 1, textAlign: "center" }]}>
          {formatDate(week, language, false)} – {formatDate(to, language)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("board.next")}
          onPress={() => setWeek(addDays(week, 7))}
          hitSlop={8}
        >
          <ChevronRight size={22} color={c.text} strokeWidth={1.75} />
        </Pressable>
      </View>
      {data.isLoading ? <Loading /> : null}
      <ErrorNotice error={data.error} appKey="planning" />
      <KpiRow>
        <Kpi label={t("compare.planned")} value={formatMinutes(planned, language)} />
        <Kpi label={t("compare.worked")} value={formatMinutes(worked, language)} tone="accent" />
        <Kpi
          label={t("compare.gap")}
          value={formatMinutes(worked - planned, language)}
          tone={worked < planned ? "warning" : "neutral"}
        />
      </KpiRow>
      <ListCard>
        {rows.map((r) => {
          const gap = r.worked_min - r.planned_min;
          return (
            <ListRow
              key={r.user_id}
              title={r.label_user}
              meta={`${t("compare.planned")} ${formatMinutes(r.planned_min, language)} · ${t("compare.worked")} ${formatMinutes(r.worked_min, language)}${r.absence_min ? ` · ${t("compare.absent")} ${formatMinutes(r.absence_min, language)}` : ""}`}
              right={
                <Badge
                  label={formatMinutes(gap, language)}
                  tone={gap < -30 ? "warning" : gap > 30 ? "accent" : "ok"}
                />
              }
            />
          );
        })}
      </ListCard>
    </Page>
  );
}
