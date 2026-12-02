import { TEMPLATES } from "@ra/flow-core";
import {
  Badge,
  EmptyState,
  ErrorNotice,
  Kpi,
  KpiRow,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  Section,
  useOrg,
} from "@ra/kit";
import { Button, Notice } from "@ra/ui";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useStats, useTick, useWorkflows } from "@/features/api";

/** Liste des flux, indicateurs et modèles. */
export default function Workflows() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const manager = can("manager");
  useTick();
  const list = useWorkflows(manager);
  const stats = useStats();
  const s = stats.data;
  return (
    <Page>
      <PageHeader
        title={t("list.title")}
        subtitle={t("list.subtitle")}
        actions={
          manager ? (
            <Button label={t("list.new")} onPress={() => router.navigate("/w/new" as never)} />
          ) : null
        }
      />
      {s ? (
        <KpiRow>
          <Kpi label={t("list.kpiActive")} value={String(s.active)} tone="accent" />
          <Kpi label={t("list.kpiRuns")} value={String(s.runs_30d)} />
          <Kpi
            label={t("list.kpiFailed")}
            value={String(s.failed_30d)}
            tone={s.failed_30d ? "danger" : "neutral"}
          />
          <Kpi
            label={t("list.kpiWaiting")}
            value={String(s.waiting)}
            tone={s.pending_approvals ? "warning" : "neutral"}
          />
        </KpiRow>
      ) : null}
      <ErrorNotice error={list.error ?? stats.error} appKey="flow" />
      {!manager ? <Notice tone="info" text={t("list.managerOnly")} /> : null}
      {manager && list.isLoading ? <Loading /> : null}
      {manager && list.data && !list.data.length ? <EmptyState title={t("list.empty")} /> : null}
      {(list.data ?? []).length ? (
        <ListCard>
          {(list.data ?? []).map((w) => (
            <ListRow
              key={w.id}
              title={w.name}
              meta={[
                t(`trigger.${w.trigger}`),
                t("list.runs", { count: w.runs_30d }),
                w.failed_30d ? t("list.failed", { count: w.failed_30d }) : "",
              ]
                .filter(Boolean)
                .join(" · ")}
              right={
                <Badge
                  label={w.active ? t("list.active") : t("list.inactive")}
                  tone={w.active ? "ok" : "neutral"}
                />
              }
              onPress={() => router.navigate(`/w/${w.id}` as never)}
            />
          ))}
        </ListCard>
      ) : null}
      {manager ? (
        <Section title={t("list.templates")}>
          <ListCard>
            {TEMPLATES.map((tpl) => (
              <ListRow
                key={tpl.id}
                title={t(`tpl.${tpl.id}`)}
                meta={t(`trigger.${tpl.workflow.trigger}`)}
                right={
                  <Button
                    variant="secondary"
                    label={t("list.use")}
                    onPress={() => router.navigate(`/w/new?tpl=${tpl.id}` as never)}
                  />
                }
              />
            ))}
          </ListCard>
        </Section>
      ) : null}
    </Page>
  );
}
