import { accountFor } from "@ra/expense-core";
import {
  addDays,
  Bars,
  Chips,
  downloadCsv,
  EmptyState,
  ErrorNotice,
  formatCents,
  Kpi,
  KpiRow,
  Loading,
  Page,
  PageHeader,
  Section,
  toCsv,
  todayIso,
  useOrg,
} from "@ra/kit";
import { Button, useTheme } from "@ra/ui";
import { Download } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAccounting, useStats } from "@/features/api";
import { language } from "@/i18n";

/** Tableau de bord des dépenses (managers) et export comptable (admins). */
export default function Dashboard() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const [range, setRange] = useState<"3" | "12">("3");
  const to = todayIso();
  const from = addDays(to, range === "3" ? -92 : -365);
  const stats = useStats(from, to, can("manager"));
  const lines = useAccounting(from, to, can("admin"));
  if (!can("manager")) {
    return (
      <Page narrow>
        <PageHeader title={t("dashboard.title")} />
        <EmptyState title={t("kit.needRole", { role: t("kit.roleManager") })} />
      </Page>
    );
  }
  const s = stats.data;
  const money = (v: number) => formatCents(v, language);
  const exportCsv = () =>
    void downloadCsv(
      `ra-expense-comptable-${from}-${to}.csv`,
      toCsv(
        ["Date", "Compte", "Libellé", "Collaborateur", "Catégorie", "Montant TTC", "TVA", "Statut"],
        (lines.data ?? []).map((l) => [
          l.day,
          accountFor(l.category),
          `${l.report_title}${l.merchant ? ` - ${l.merchant}` : ""}`,
          l.user_label,
          t(`category.${l.category}`),
          (l.amount_cents / 100).toFixed(2).replace(".", ","),
          (l.vat_cents / 100).toFixed(2).replace(".", ","),
          l.status,
        ]),
      ),
    );
  return (
    <Page>
      <PageHeader
        title={t("dashboard.title")}
        subtitle={t("dashboard.subtitle")}
        actions={
          can("admin") ? (
            <Button
              variant="secondary"
              label={t("dashboard.export")}
              icon={<Download size={16} color={c.text} strokeWidth={1.75} />}
              onPress={exportCsv}
            />
          ) : undefined
        }
      />
      <Chips
        value={range}
        onChange={setRange}
        options={[
          { value: "3", label: t("dashboard.months3") },
          { value: "12", label: t("dashboard.months12") },
        ]}
      />
      {stats.isLoading ? <Loading /> : null}
      <ErrorNotice error={stats.error ?? lines.error} appKey="expense" />
      {s ? (
        <>
          <KpiRow>
            <Kpi label={t("dashboard.total")} value={money(s.total_cents)} tone="accent" />
            <Kpi
              label={t("dashboard.toApprove")}
              value={money(s.to_approve_cents)}
              hint={`${s.to_approve_count}`}
              tone={s.to_approve_count ? "warning" : "neutral"}
            />
            <Kpi label={t("dashboard.toPay")} value={money(s.to_pay_cents)} />
            <Kpi
              label={t("dashboard.overCap")}
              value={String(s.over_cap_count)}
              tone={s.over_cap_count ? "warning" : "neutral"}
            />
          </KpiRow>
          {s.by_category.length ? (
            <Section title={t("dashboard.byCategory")}>
              <Bars
                data={s.by_category.map((x) => ({
                  label: t(`category.${x.category}`),
                  value: x.cents,
                }))}
                format={money}
              />
            </Section>
          ) : null}
          {s.by_month.length ? (
            <Section title={t("dashboard.byMonth")}>
              <Bars
                data={s.by_month.map((x) => ({ label: x.month, value: x.cents }))}
                format={money}
              />
            </Section>
          ) : null}
          {s.by_user.length ? (
            <Section title={t("dashboard.byUser")}>
              <Bars
                data={s.by_user.map((x) => ({ label: x.label, value: x.cents }))}
                format={money}
              />
            </Section>
          ) : null}
        </>
      ) : null}
    </Page>
  );
}
