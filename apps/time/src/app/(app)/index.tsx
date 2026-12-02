import {
  Badge,
  ErrorNotice,
  formatMinutes,
  formatTime,
  isoWeekStart,
  Kpi,
  KpiRow,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  Section,
  todayIso,
} from "@ra/kit";
import { allowedActions, liveWorked, type PunchKind } from "@ra/time-core";
import { Button, Card, space, Text, textStyles, useTheme } from "@ra/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useMyState, usePunch, useWeek } from "@/features/api";
import { language } from "@/i18n";

const STATE_TONE = { off: "neutral", working: "ok", break: "warning" } as const;

/** Écran principal : pointer, et voir sa journée et sa semaine. */
export default function Clock() {
  const { t } = useTranslation();
  const c = useTheme();
  const state = useMyState();
  const punch = usePunch();
  const week = useWeek(isoWeekStart(todayIso()));
  const [now, setNow] = useState(() => new Date());

  // Le temps travaillé avance pendant qu'on est au travail.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const s = state.data;
  const worked = s ? (s.state === "working" ? liveWorked(s.punches, now) : s.worked_min) : 0;
  const mine = week.data?.[0];

  return (
    <Page narrow>
      <PageHeader
        title={t("clock.title")}
        subtitle={new Date().toLocaleDateString(language, {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}
      />
      {state.isLoading ? <Loading /> : null}
      <ErrorNotice error={state.error} appKey="time" />
      {s ? (
        <Card>
          <View
            style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
          >
            <Badge label={t(`state.${s.state}`)} tone={STATE_TONE[s.state]} />
            <Text style={[textStyles.meta, { color: c.textFaint }]}>
              {t("clock.planned")} {formatMinutes(s.scheduled_min, language)}
            </Text>
          </View>
          <View>
            <Text style={[textStyles.meta, { color: c.textSecondary }]}>{t("clock.worked")}</Text>
            <Text style={[textStyles.display, { color: c.text, fontVariant: ["tabular-nums"] }]}>
              {formatMinutes(worked, language)}
            </Text>
            <Text style={[textStyles.meta, { color: c.textFaint }]}>
              {t("clock.breaks")} {formatMinutes(s.break_min, language)}
            </Text>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {allowedActions(s.state).map((kind: PunchKind, i) => (
              <View key={kind} style={{ flexGrow: 1, flexBasis: 160 }}>
                <Button
                  variant={i === 0 ? "primary" : "secondary"}
                  label={t(`punch.${kind}`)}
                  loading={punch.isPending && punch.variables === kind}
                  disabled={punch.isPending}
                  onPress={() => punch.mutate(kind)}
                />
              </View>
            ))}
          </View>
          <ErrorNotice error={punch.error} appKey="time" />
        </Card>
      ) : null}

      {s ? (
        <Section title={t("clock.todayPunches")}>
          {s.punches.length === 0 ? (
            <Text style={[textStyles.body, { color: c.textMuted }]}>{t("clock.none")}</Text>
          ) : (
            <ListCard>
              {s.punches.map((p) => (
                <ListRow
                  key={p.id}
                  title={t(`punch.${p.kind}`)}
                  meta={p.source === "manual" ? t("clock.manual") : undefined}
                  right={
                    <Text style={[textStyles.label, { color: c.text }]}>
                      {formatTime(p.at, language)}
                    </Text>
                  }
                />
              ))}
            </ListCard>
          )}
        </Section>
      ) : null}

      {mine ? (
        <Section
          title={t("clock.week")}
          right={
            <Badge
              label={t(`status.${mine.status}`)}
              tone={
                mine.status === "approved"
                  ? "ok"
                  : mine.status === "rejected"
                    ? "danger"
                    : "neutral"
              }
            />
          }
        >
          <KpiRow>
            <Kpi
              label={t("sheet.worked")}
              value={formatMinutes(mine.worked_min, language)}
              hint={`/ ${formatMinutes(mine.target_min, language)}`}
              tone="accent"
            />
            <Kpi
              label={t("sheet.overtime")}
              value={formatMinutes(mine.ot_tier1_min + mine.ot_tier2_min, language)}
            />
            <Kpi label={t("sheet.late")} value={formatMinutes(mine.late_min, language)} />
          </KpiRow>
        </Section>
      ) : null}
    </Page>
  );
}
