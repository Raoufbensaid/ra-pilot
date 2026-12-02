import {
  Badge,
  ErrorNotice,
  formatDate,
  formatTime,
  Loading,
  Page,
  PageHeader,
  Section,
} from "@ra/kit";
import { Button, Card, Text, textStyles, useTheme } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { useRun } from "@/features/api";
import { RUN_TONE } from "@/features/tones";
import { language } from "@/i18n";

/** Un passage : données de l'événement et journal étape par étape. */
export default function RunPage() {
  const { t } = useTranslation();
  const c = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRun(String(id));
  if (q.isLoading) return <Loading />;
  if (!q.data)
    return (
      <Page>
        <ErrorNotice error={q.error} appKey="flow" />
      </Page>
    );
  const r = q.data;
  const when = (iso: string) =>
    `${formatDate(iso.slice(0, 10), language)} ${formatTime(iso, language)}`;
  return (
    <Page narrow>
      <PageHeader
        title={r.workflow}
        subtitle={when(r.started_at)}
        actions={
          <Button
            variant="ghost"
            label={`← ${t("runs.back")}`}
            onPress={() => router.navigate("/runs" as never)}
          />
        }
      />
      <Badge label={t(`runStatus.${r.status}`)} tone={RUN_TONE[r.status]} />
      {r.resume_at ? (
        <Text style={[textStyles.body, { color: c.textSecondary }]}>
          {t("runs.resume", { date: when(r.resume_at) })}
        </Text>
      ) : null}
      <Section title={t("runs.logs")}>
        <Card>
          {r.logs.map((l) => (
            <Text
              key={`${l.at}-${l.step}-${l.message}`}
              style={[textStyles.body, { color: c.text }]}
            >
              {formatTime(l.at, language)} · {l.step + 1}. {l.message}
            </Text>
          ))}
        </Card>
      </Section>
      <Section title={t("runs.payload")}>
        <Card>
          <Text
            selectable
            style={[textStyles.meta, { color: c.textSecondary, fontFamily: "monospace" }]}
          >
            {JSON.stringify(r.payload, null, 2)}
          </Text>
        </Card>
      </Section>
    </Page>
  );
}
