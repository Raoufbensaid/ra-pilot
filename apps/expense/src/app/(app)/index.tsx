import {
  Badge,
  EmptyState,
  ErrorNotice,
  formatCents,
  formatDate,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
} from "@ra/kit";
import { Button, Card, Field } from "@ra/ui";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { type ReportStatus, useReports, useSaveReport } from "@/features/api";
import { language } from "@/i18n";

export const STATUS_TONE: Record<ReportStatus, "neutral" | "warning" | "ok" | "danger" | "accent"> =
  {
    draft: "neutral",
    submitted: "warning",
    approved: "accent",
    rejected: "danger",
    paid: "ok",
  };

/** Mes notes de frais. */
export default function Reports() {
  const { t } = useTranslation();
  const list = useReports("mine");
  const create = useSaveReport();
  const [title, setTitle] = useState("");
  return (
    <Page narrow>
      <PageHeader title={t("reports.title")} subtitle={t("reports.subtitle")} />
      <Card>
        <Field label={t("reports.name")} value={title} onChangeText={setTitle} maxLength={120} />
        <ErrorNotice error={create.error} appKey="expense" />
        <Button
          label={t("reports.create")}
          loading={create.isPending}
          disabled={!title.trim()}
          onPress={() =>
            create.mutate(
              { id: null, title },
              { onSuccess: (id) => router.navigate(`/report/${id}` as never) },
            )
          }
        />
      </Card>
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error} appKey="expense" />
      {list.data && list.data.length === 0 ? (
        <EmptyState title={t("reports.empty")} body={t("reports.emptyBody")} />
      ) : null}
      {(list.data ?? []).length ? (
        <ListCard>
          {(list.data ?? []).map((r) => (
            <ListRow
              key={r.id}
              title={r.title}
              meta={`${formatDate(r.created_at.slice(0, 10), language)} · ${t("reports.items", { count: r.items })} · ${formatCents(r.total_cents, language)}`}
              right={<Badge label={t(`status.${r.status}`)} tone={STATUS_TONE[r.status]} />}
              onPress={() => router.navigate(`/report/${r.id}` as never)}
            />
          ))}
        </ListCard>
      ) : null}
    </Page>
  );
}
