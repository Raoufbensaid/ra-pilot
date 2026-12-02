import {
  Badge,
  EmptyState,
  ErrorNotice,
  formatDate,
  formatTime,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  useOrg,
} from "@ra/kit";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useRuns } from "@/features/api";
import { RUN_TONE } from "@/features/tones";
import { language } from "@/i18n";

/** Historique de tous les passages. */
export default function Runs() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const list = useRuns(null, can("manager"));
  return (
    <Page narrow>
      <PageHeader title={t("runs.title")} subtitle={t("runs.subtitle")} />
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error} appKey="flow" />
      {list.data && !list.data.length ? <EmptyState title={t("runs.empty")} /> : null}
      {(list.data ?? []).length ? (
        <ListCard>
          {(list.data ?? []).map((r) => (
            <ListRow
              key={r.id}
              title={r.workflow}
              meta={[
                `${formatDate(r.started_at.slice(0, 10), language, false)} ${formatTime(r.started_at, language)}`,
                t("runs.step", { step: Math.min(r.step + 1, r.steps), steps: r.steps }),
                r.error,
              ]
                .filter(Boolean)
                .join(" · ")}
              right={<Badge label={t(`runStatus.${r.status}`)} tone={RUN_TONE[r.status]} />}
              onPress={() => router.navigate(`/r/${r.id}` as never)}
            />
          ))}
        </ListCard>
      ) : null}
    </Page>
  );
}
