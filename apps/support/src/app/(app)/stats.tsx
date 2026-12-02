import {
  Bars,
  ErrorNotice,
  formatDate,
  formatMinutes,
  Kpi,
  KpiRow,
  Loading,
  Page,
  PageHeader,
  Section,
} from "@ra/kit";
import { Card, Text, textStyles, useTheme } from "@ra/ui";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { type Stats, useStats } from "@/features/api";
import { language } from "@/i18n";

/** Points à retenir, calculés uniquement à partir des chiffres réels. */
function insights(s: Stats, t: TFunction): string[] {
  const out: string[] = [];
  if (s.breached) out.push(t("stats.insightBreached", { count: s.breached }));
  if (s.unassigned) out.push(t("stats.insightUnassigned", { count: s.unassigned }));
  const top = s.by_category[0];
  if (top && top.count >= 3 && s.created_30d && top.count / s.created_30d >= 0.4) {
    out.push(
      t("stats.insightCategory", { category: t(`category.${top.category}`), count: top.count }),
    );
  }
  if (s.csat !== null && s.csat_count >= 3 && s.csat < 3.5)
    out.push(t("stats.insightCsat", { score: s.csat }));
  return out;
}

export default function SupportStats() {
  const { t } = useTranslation();
  const c = useTheme();
  const q = useStats();
  const s = q.data;
  const notes = s ? insights(s, t) : [];
  return (
    <Page narrow>
      <PageHeader title={t("stats.title")} subtitle={t("stats.subtitle")} />
      {q.isLoading ? <Loading /> : null}
      <ErrorNotice error={q.error} appKey="support" />
      {s ? (
        <>
          <KpiRow>
            <Kpi label={t("stats.created")} value={String(s.created_30d)} />
            <Kpi label={t("stats.solved")} value={String(s.solved_30d)} tone="accent" />
            <Kpi
              label={t("stats.firstResponse")}
              value={
                s.first_response_min === null ? "—" : formatMinutes(s.first_response_min, language)
              }
            />
            <Kpi
              label={t("stats.resolution")}
              value={s.resolution_min === null ? "—" : formatMinutes(s.resolution_min, language)}
            />
            <Kpi
              label={t("stats.slaMet")}
              value={s.sla_met_pct === null ? "—" : `${s.sla_met_pct} %`}
              tone={s.sla_met_pct !== null && s.sla_met_pct < 80 ? "warning" : "neutral"}
            />
            <Kpi
              label={t("stats.csat")}
              value={s.csat === null ? "—" : `${s.csat}/5`}
              hint={t("stats.csatCount", { count: s.csat_count })}
            />
          </KpiRow>
          <Section title={t("stats.insights")}>
            <Card>
              {(notes.length ? notes : [t("stats.insightNone")]).map((n) => (
                <Text key={n} style={[textStyles.body, { color: c.text }]}>
                  • {n}
                </Text>
              ))}
            </Card>
          </Section>
          {s.by_category.length ? (
            <Section title={t("stats.byCategory")}>
              <Card>
                <Bars
                  data={s.by_category.map((x) => ({
                    label: t(`category.${x.category}`),
                    value: x.count,
                  }))}
                  format={String}
                />
              </Card>
            </Section>
          ) : null}
          {s.by_day.length ? (
            <Section title={t("stats.byDay")}>
              <Card>
                <Bars
                  data={s.by_day.map((x) => ({
                    label: formatDate(x.day, language, false),
                    value: x.count,
                  }))}
                  format={String}
                />
              </Card>
            </Section>
          ) : null}
        </>
      ) : null}
    </Page>
  );
}
