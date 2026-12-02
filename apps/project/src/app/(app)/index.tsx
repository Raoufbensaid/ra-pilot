import {
  Badge,
  EmptyState,
  ErrorNotice,
  formatCents,
  formatDate,
  formatMinutes,
  Kpi,
  KpiRow,
  ListCard,
  ListRow,
  Loading,
  matches,
  Page,
  PageHeader,
  SearchBox,
  Section,
  SelectField,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, space } from "@ra/ui";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useDeals, useFromDeal, useProjects, useStats } from "@/features/api";
import { ProjectForm } from "@/features/project-form";
import { PROJECT_TONE } from "@/features/tones";
import { language } from "@/i18n";

function FromDeal() {
  const { t } = useTranslation();
  const deals = useDeals();
  const create = useFromDeal();
  const [deal, setDeal] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const free = (deals.data ?? []).filter((d) => !d.used);
  if (!free.length) return null;
  return (
    <Card>
      <SelectField
        label={t("projects.fromDeal")}
        value={deal}
        onChange={setDeal}
        options={free.map((d) => ({
          value: d.id,
          label: `${d.title} · ${d.client} · ${formatCents(d.amount_cents, language)}`,
        }))}
      />
      {deal ? (
        <>
          <Field
            label={t("projects.dealCode")}
            value={code}
            onChangeText={(v) => setCode(v.toUpperCase())}
            maxLength={20}
          />
          <ErrorNotice error={create.error} appKey="project" />
          <Button
            label={t("projects.create")}
            loading={create.isPending}
            onPress={() =>
              create.mutate(
                { deal, code },
                { onSuccess: (id) => router.navigate(`/p/${id}` as never) },
              )
            }
          />
        </>
      ) : null}
    </Card>
  );
}

/** Accueil de Ra Project : indicateurs et liste des projets. */
export default function Projects() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const list = useProjects();
  const stats = useStats();
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const s = stats.data;
  const rows = (list.data ?? []).filter((p) =>
    matches(`${p.code} ${p.name} ${p.client_name}`, query),
  );
  return (
    <Page>
      <PageHeader
        title={t("projects.title")}
        subtitle={t("projects.subtitle")}
        actions={
          <Button
            label={adding ? t("kit.close") : t("projects.new")}
            onPress={() => setAdding(!adding)}
          />
        }
      />
      {s ? (
        <KpiRow>
          <Kpi label={t("projects.active")} value={String(s.active)} tone="accent" />
          <Kpi
            label={t("projects.atRisk")}
            value={String(s.at_risk)}
            tone={s.at_risk ? "warning" : "neutral"}
          />
          <Kpi label={t("projects.openTasks")} value={String(s.open_tasks)} />
          <Kpi
            label={t("projects.lateTasks")}
            value={String(s.late_tasks)}
            tone={s.late_tasks ? "danger" : "neutral"}
          />
          <Kpi label={t("projects.done30")} value={String(s.done_30d)} />
          <Kpi label={t("projects.logged30")} value={formatMinutes(s.logged_30d_min, language)} />
        </KpiRow>
      ) : null}
      {adding ? (
        <Section title={t("projects.new")}>
          <View style={{ gap: space.sm }}>
            <ProjectForm onDone={(id) => router.navigate(`/p/${id}` as never)} />
            {can("member") ? <FromDeal /> : null}
          </View>
        </Section>
      ) : null}
      <SearchBox value={query} onChange={setQuery} />
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error ?? stats.error} appKey="project" />
      {list.data && list.data.length === 0 ? <EmptyState title={t("projects.empty")} /> : null}
      {rows.length ? (
        <ListCard>
          {rows.map((p) => (
            <ListRow
              key={p.id}
              title={`${p.code} · ${p.name}`}
              meta={[
                p.client_name,
                p.owner_label,
                t("projects.progress", { done: p.done, total: p.tasks }),
                p.late ? t("projects.late", { count: p.late }) : "",
                p.budget_cents
                  ? t("projects.spent", {
                      spent: formatCents(p.spent_cents, language),
                      budget: formatCents(p.budget_cents, language),
                    })
                  : "",
                p.due_date ? formatDate(p.due_date, language) : "",
              ]
                .filter(Boolean)
                .join(" · ")}
              right={<Badge label={t(`projectStatus.${p.status}`)} tone={PROJECT_TONE[p.status]} />}
              onPress={() => router.navigate(`/p/${p.id}` as never)}
            />
          ))}
        </ListCard>
      ) : null}
    </Page>
  );
}
