import { EmptyState, ErrorNotice, Kpi, KpiRow, Loading, Page, PageHeader, useOrg } from "@ra/kit";
import { useTranslation } from "react-i18next";
import { useStats } from "@/features/api";
import { sizeLabel } from "./index";

/** Vue d'ensemble des documents (managers). */
export default function Stats() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const s = useStats(can("manager"));
  if (!can("manager")) {
    return (
      <Page narrow>
        <PageHeader title={t("stats.title")} />
        <EmptyState title={t("kit.needRole", { role: t("kit.roleManager") })} />
      </Page>
    );
  }
  const v = s.data;
  return (
    <Page>
      <PageHeader title={t("stats.title")} />
      {s.isLoading ? <Loading /> : null}
      <ErrorNotice error={s.error} appKey="docs" />
      {v ? (
        <KpiRow>
          <Kpi label={t("stats.documents")} value={String(v.documents)} tone="accent" />
          <Kpi label={t("stats.archived")} value={String(v.archived)} />
          <Kpi label={t("stats.size")} value={sizeLabel(v.size_bytes) || "0 Ko"} />
          <Kpi label={t("stats.shares")} value={String(v.active_shares)} />
          <Kpi
            label={t("stats.retention")}
            value={String(v.retention_ending)}
            tone={v.retention_ending ? "warning" : "neutral"}
          />
        </KpiRow>
      ) : null}
    </Page>
  );
}
