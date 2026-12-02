import {
  Badge,
  EmptyState,
  ErrorNotice,
  formatCents,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  Section,
  useOrg,
} from "@ra/kit";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useReports } from "@/features/api";
import { language } from "@/i18n";
import { STATUS_TONE } from "./index";

/** Notes de l'équipe : à valider (managers), à rembourser (admins). */
export default function Approvals() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const team = useReports("team", can("manager"));
  if (!can("manager")) {
    return (
      <Page narrow>
        <PageHeader title={t("approvals.title")} />
        <EmptyState title={t("kit.needRole", { role: t("kit.roleManager") })} />
      </Page>
    );
  }
  const all = team.data ?? [];
  const groups: [string, typeof all][] = [
    [t("approvals.toApprove"), all.filter((r) => r.status === "submitted")],
    [t("approvals.toPay"), all.filter((r) => r.status === "approved")],
  ];
  return (
    <Page narrow>
      <PageHeader title={t("approvals.title")} subtitle={t("approvals.subtitle")} />
      {team.isLoading ? <Loading /> : null}
      <ErrorNotice error={team.error} appKey="expense" />
      {groups.map(([title, rows]) => (
        <Section key={title} title={`${title} (${rows.length})`}>
          {rows.length === 0 ? (
            <EmptyState title={t("approvals.empty")} />
          ) : (
            <ListCard>
              {rows.map((r) => (
                <ListRow
                  key={r.id}
                  title={`${r.user_label} · ${r.title}`}
                  meta={`${t("reports.items", { count: r.items })}${r.over_cap ? ` · ${t("report.overCap")}` : ""}`}
                  right={
                    <Badge
                      label={formatCents(r.total_cents, language)}
                      tone={STATUS_TONE[r.status]}
                    />
                  }
                  onPress={() => router.navigate(`/report/${r.id}` as never)}
                />
              ))}
            </ListCard>
          )}
        </Section>
      ))}
    </Page>
  );
}
