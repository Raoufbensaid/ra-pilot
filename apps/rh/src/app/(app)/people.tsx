import {
  Badge,
  Chips,
  EmptyState,
  ErrorNotice,
  ListCard,
  ListRow,
  Loading,
  matches,
  Page,
  PageHeader,
  SearchBox,
  useOrg,
} from "@ra/kit";
import { type EmployeeStatus, probationStatus } from "@ra/rh-core";
import { Button } from "@ra/ui";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useEmployees } from "@/features/api";
import { IdentityForm } from "@/features/employee-file";

type Filter = "all" | EmployeeStatus;

/** Liste des dossiers (managers), création (admin RH). */
export default function People() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const list = useEmployees();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const shown = (list.data ?? []).filter(
    (e) =>
      (filter === "all" || e.status === filter) &&
      (!query || matches(`${e.first_name} ${e.last_name} ${e.job_title} ${e.department}`, query)),
  );
  return (
    <Page>
      <PageHeader
        title={t("people.title")}
        subtitle={t("people.subtitle")}
        actions={
          can("admin") ? (
            <Button
              label={adding ? t("kit.close") : t("people.add")}
              onPress={() => setAdding(!adding)}
            />
          ) : undefined
        }
      />
      {adding ? (
        <IdentityForm
          onSaved={(id) => {
            setAdding(false);
            router.navigate(`/person/${id}` as never);
          }}
        />
      ) : null}
      <SearchBox value={query} onChange={setQuery} />
      <Chips<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: t("kit.all") },
          ...(["onboarding", "active", "leaving", "left"] as const).map((s) => ({
            value: s,
            label: t(`status.${s}`),
          })),
        ]}
      />
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error} appKey="rh" />
      {list.data && list.data.length === 0 ? (
        <EmptyState title={t("people.empty")} body={t("people.emptyBody")} />
      ) : null}
      {shown.length ? (
        <ListCard>
          {shown.map((e) => {
            const probation = probationStatus(e.probation_end, today);
            return (
              <ListRow
                key={e.id}
                title={`${e.first_name} ${e.last_name}`}
                meta={[e.job_title, e.department, e.manager_label].filter(Boolean).join(" · ")}
                onPress={() => router.navigate(`/person/${e.id}` as never)}
                right={
                  <Badge
                    label={
                      probation === "ending" ? t("dashboard.probation") : t(`status.${e.status}`)
                    }
                    tone={
                      probation === "ending" ? "warning" : e.status === "active" ? "ok" : "neutral"
                    }
                  />
                }
              />
            );
          })}
        </ListCard>
      ) : null}
    </Page>
  );
}
