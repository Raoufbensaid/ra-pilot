import {
  Bars,
  downloadCsv,
  EmptyState,
  ErrorNotice,
  formatMinutes,
  Kpi,
  KpiRow,
  ListCard,
  ListRow,
  Loading,
  monthBounds,
  Page,
  PageHeader,
  Section,
  toCsv,
  todayIso,
  useMemberLabel,
  useOrg,
} from "@ra/kit";
import { Button, space, Text, textStyles, useTheme } from "@ra/ui";
import { ChevronLeft, ChevronRight, Download } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { useTotals } from "@/features/api";
import { language } from "@/i18n";

/** Rapport mensuel de l'équipe (managers) : heures, retards, absences, export. */
export default function Reports() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const label = useMemberLabel();
  const [anchor, setAnchor] = useState(todayIso());
  const { from, to } = monthBounds(anchor);
  const totals = useTotals(from, to, can("manager"));
  const list = [...(totals.data ?? [])].sort((a, b) => b.worked_min - a.worked_min);
  const sum = (k: "worked_min" | "scheduled_min" | "late_min" | "absence_min") =>
    list.reduce((a, r) => a + r[k], 0);
  const month = new Date(`${from}T00:00:00Z`).toLocaleDateString(language, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const move = (dir: number) => {
    const [y, m] = from.split("-").map(Number);
    setAnchor(new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1 + dir, 1)).toISOString().slice(0, 10));
  };

  const exportCsv = () =>
    void downloadCsv(
      t("reports.csvName", { month: from.slice(0, 7) }),
      toCsv(
        [
          t("team.member"),
          `${t("reports.worked")} (min)`,
          `${t("reports.planned")} (min)`,
          `${t("reports.lates")} (min)`,
          "Jours en retard",
          `${t("reports.absences")} (min)`,
        ],
        list.map((r) => [
          label(r.user_id),
          r.worked_min,
          r.scheduled_min,
          r.late_min,
          r.late_days,
          r.absence_min,
        ]),
      ),
    );

  if (!can("manager")) {
    return (
      <Page narrow>
        <PageHeader title={t("reports.title")} />
        <EmptyState title={t("kit.needRole", { role: t("kit.roleManager") })} />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title={t("reports.title")}
        subtitle={t("reports.subtitle")}
        actions={
          <Button
            variant="secondary"
            label={t("kit.exportCsv")}
            icon={<Download size={16} color={c.text} strokeWidth={1.75} />}
            onPress={exportCsv}
          />
        }
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("sheet.prev")}
          onPress={() => move(-1)}
          hitSlop={8}
        >
          <ChevronLeft size={22} color={c.text} strokeWidth={1.75} />
        </Pressable>
        <Text style={[textStyles.label, { color: c.text, flex: 1, textAlign: "center" }]}>
          {month}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("sheet.next")}
          onPress={() => move(1)}
          hitSlop={8}
        >
          <ChevronRight size={22} color={c.text} strokeWidth={1.75} />
        </Pressable>
      </View>
      {totals.isLoading ? <Loading /> : null}
      <ErrorNotice error={totals.error} appKey="time" />
      <KpiRow>
        <Kpi
          label={t("reports.worked")}
          value={formatMinutes(sum("worked_min"), language)}
          tone="accent"
        />
        <Kpi label={t("reports.planned")} value={formatMinutes(sum("scheduled_min"), language)} />
        <Kpi label={t("reports.lates")} value={formatMinutes(sum("late_min"), language)} />
        <Kpi label={t("reports.absences")} value={formatMinutes(sum("absence_min"), language)} />
      </KpiRow>
      {list.length > 0 ? (
        <>
          <Section title={t("reports.byMember")}>
            <Bars
              data={list.map((r) => ({ label: label(r.user_id), value: r.worked_min }))}
              format={(v) => formatMinutes(v, language)}
            />
          </Section>
          <ListCard>
            {list.map((r) => (
              <ListRow
                key={r.user_id}
                title={label(r.user_id)}
                meta={[
                  `${t("reports.planned")} ${formatMinutes(r.scheduled_min, language)}`,
                  r.late_days ? t("reports.lateDays", { count: r.late_days }) : "",
                  r.absence_min
                    ? `${t("reports.absences")} ${formatMinutes(r.absence_min, language)}`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                right={
                  <Text style={[textStyles.label, { color: c.text }]}>
                    {formatMinutes(r.worked_min, language)}
                  </Text>
                }
              />
            ))}
          </ListCard>
        </>
      ) : null}
    </Page>
  );
}
