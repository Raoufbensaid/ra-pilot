import {
  Badge,
  EmptyState,
  ErrorNotice,
  formatDate,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  todayIso,
} from "@ra/kit";
import { isLate } from "@ra/project-core";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useMyTasks } from "@/features/api";
import { language } from "@/i18n";

/** Tâches assignées à la personne, non terminées, par échéance. */
export default function Mine() {
  const { t } = useTranslation();
  const list = useMyTasks();
  const today = todayIso();
  return (
    <Page narrow>
      <PageHeader title={t("mine.title")} subtitle={t("mine.subtitle")} />
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error} appKey="project" />
      {list.data && list.data.length === 0 ? <EmptyState title={t("mine.empty")} /> : null}
      {(list.data ?? []).length ? (
        <ListCard>
          {(list.data ?? []).map((x) => (
            <ListRow
              key={x.id}
              title={`${x.milestone ? "◆ " : ""}${x.title}`}
              meta={[
                `${x.project_code} · ${x.project_name}`,
                t(`priority.${x.priority}`),
                x.due_date ? formatDate(x.due_date, language) : "",
                isLate(x, today) ? t("task.late") : "",
              ]
                .filter(Boolean)
                .join(" · ")}
              right={
                <Badge
                  label={t(`status.${x.status}`)}
                  tone={isLate(x, today) ? "danger" : x.status === "todo" ? "neutral" : "accent"}
                />
              }
              onPress={() => router.navigate(`/p/${x.project_id}` as never)}
            />
          ))}
        </ListCard>
      ) : null}
    </Page>
  );
}
