import {
  Bars,
  ErrorNotice,
  Kpi,
  KpiRow,
  Loading,
  Page,
  PageHeader,
  Section,
  useOrg,
} from "@ra/kit";
import { Text, textStyles, useTheme } from "@ra/ui";
import { Redirect } from "expo-router";
import { useTranslation } from "react-i18next";
import { useDashboard } from "@/features/api";

/** Tableau de bord RH (managers et admins) ; un salarié va directement à son dossier. */
export default function Dashboard() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const d = useDashboard(can("manager"));
  if (!can("manager")) return <Redirect href="/me" />;
  const v = d.data;
  return (
    <Page>
      <PageHeader title={t("dashboard.title")} subtitle={t("dashboard.subtitle")} />
      {d.isLoading ? <Loading /> : null}
      <ErrorNotice error={d.error} appKey="rh" />
      {v ? (
        <>
          <KpiRow>
            <Kpi label={t("dashboard.headcount")} value={String(v.headcount)} tone="accent" />
            <Kpi label={t("dashboard.onboarding")} value={String(v.onboarding)} />
            <Kpi label={t("dashboard.leaving")} value={String(v.leaving)} />
            <Kpi label={t("dashboard.absentToday")} value={String(v.absent_today)} />
          </KpiRow>
          <KpiRow>
            <Kpi
              label={t("dashboard.pendingLeave")}
              value={String(v.pending_leave)}
              tone={v.pending_leave ? "warning" : "neutral"}
            />
            <Kpi
              label={t("dashboard.probation")}
              value={String(v.probation_ending)}
              tone={v.probation_ending ? "warning" : "neutral"}
            />
            <Kpi
              label={t("dashboard.contracts")}
              value={String(v.contracts_ending)}
              tone={v.contracts_ending ? "warning" : "neutral"}
            />
            <Kpi label={t("dashboard.reviews")} value={String(v.reviews_planned)} />
          </KpiRow>
          <KpiRow>
            <Kpi label={t("dashboard.hires")} value={String(v.hires_year)} />
            <Kpi label={t("dashboard.exits")} value={String(v.exits_year)} />
            <Kpi label={t("dashboard.leaveDays")} value={String(v.leave_days_year)} />
            <Kpi label={t("dashboard.trainingHours")} value={String(v.training_hours_year)} />
          </KpiRow>
          {v.by_department.length ? (
            <Section title={t("dashboard.byDepartment")}>
              <Bars
                data={v.by_department.map((x) => ({ label: x.department, value: x.count }))}
                format={(n) => String(n)}
              />
            </Section>
          ) : null}
        </>
      ) : null}
      <Text style={[textStyles.meta, { color: c.textFaint }]}>{t("dashboard.note")}</Text>
    </Page>
  );
}
