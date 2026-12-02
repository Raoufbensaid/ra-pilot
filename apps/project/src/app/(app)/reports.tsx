import {
  addDays,
  Bars,
  Chips,
  EmptyState,
  ErrorNotice,
  formatMinutes,
  Loading,
  monthBounds,
  Page,
  PageHeader,
  Section,
  todayIso,
  useOrg,
} from "@ra/kit";
import { Card, space, Text, textStyles, useTheme } from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useStats, useUtilization } from "@/features/api";
import { language } from "@/i18n";

/** Charge de l'équipe et temps projets comparé au temps pointé (Ra Time). */
export default function Reports() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const manager = can("manager");
  const [period, setPeriod] = useState<"month" | "last">("month");
  const this_ = monthBounds(todayIso());
  const range = period === "month" ? this_ : monthBounds(addDays(this_.from, -1));
  const stats = useStats();
  const util = useUtilization(range.from, range.to, manager);
  if (!manager)
    return (
      <Page narrow>
        <EmptyState title={t("reports.managerOnly")} />
      </Page>
    );
  const rows = (util.data ?? []).filter((r) => r.project_min || r.worked_min);
  return (
    <Page narrow>
      <PageHeader title={t("reports.title")} subtitle={t("reports.subtitle")} />
      {stats.isLoading || util.isLoading ? <Loading /> : null}
      <ErrorNotice error={stats.error ?? util.error} appKey="project" />
      <Section title={t("reports.workload")}>
        <Card>
          {stats.data?.workload.length ? (
            <Bars
              data={stats.data.workload.map((w) => ({ label: w.label, value: w.open }))}
              format={(v) => String(v)}
            />
          ) : (
            <Text style={[textStyles.body, { color: c.textSecondary }]}>{t("reports.noData")}</Text>
          )}
        </Card>
      </Section>
      <Section title={t("reports.utilization")}>
        <Chips
          value={period}
          onChange={setPeriod}
          options={[
            { value: "month", label: t("reports.month") },
            { value: "last", label: t("reports.last") },
          ]}
        />
        <Card>
          {rows.length ? (
            rows.map((r) => (
              <View
                key={r.user_id}
                style={{
                  flexDirection: "row",
                  gap: space.sm,
                  paddingVertical: 4,
                  borderBottomWidth: 1,
                  borderBottomColor: c.border,
                }}
              >
                <Text style={[textStyles.body, { color: c.text, flex: 1 }]}>{r.label}</Text>
                <Text style={[textStyles.meta, { color: c.textSecondary, width: 110 }]}>
                  {t("reports.project")} {formatMinutes(r.project_min, language)}
                </Text>
                <Text style={[textStyles.meta, { color: c.textSecondary, width: 110 }]}>
                  {t("reports.worked")} {formatMinutes(r.worked_min, language)}
                </Text>
                <Text
                  style={[
                    textStyles.label,
                    {
                      color: r.worked_min && r.project_min > r.worked_min ? c.danger : c.text,
                      width: 60,
                      textAlign: "right",
                    },
                  ]}
                >
                  {r.worked_min ? `${Math.round((r.project_min / r.worked_min) * 100)} %` : "—"}
                </Text>
              </View>
            ))
          ) : (
            <Text style={[textStyles.body, { color: c.textSecondary }]}>{t("reports.noData")}</Text>
          )}
        </Card>
      </Section>
    </Page>
  );
}
