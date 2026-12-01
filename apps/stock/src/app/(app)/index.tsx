import {
  Badge,
  Bars,
  EmptyState,
  ErrorNotice,
  formatCents,
  Kpi,
  KpiRow,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  Section,
} from "@ra/kit";
import { useTranslation } from "react-i18next";
import { useDashboard } from "@/features/api";
import { language } from "@/i18n";

const n = (v: number) => Number(v).toLocaleString(language, { maximumFractionDigits: 3 });

/** Tableau de bord du stock : valeur, alertes, activité. */
export default function Dashboard() {
  const { t } = useTranslation();
  const d = useDashboard();
  const v = d.data;
  const money = (c: number) => formatCents(c, language);
  return (
    <Page>
      <PageHeader title={t("dashboard.title")} subtitle={t("dashboard.subtitle")} />
      {d.isLoading ? <Loading /> : null}
      <ErrorNotice error={d.error} appKey="stock" />
      {v ? (
        <>
          <KpiRow>
            <Kpi label={t("dashboard.value")} value={money(v.value_cents)} tone="accent" />
            <Kpi label={t("dashboard.saleValue")} value={money(v.sale_value_cents)} />
            <Kpi label={t("dashboard.products")} value={String(v.products)} />
            <Kpi
              label={t("dashboard.low")}
              value={String(v.low.length)}
              tone={v.low.length ? "warning" : "neutral"}
            />
          </KpiRow>
          <KpiRow>
            <Kpi label={t("dashboard.movements")} value={String(v.movements_30d)} />
            <Kpi label={t("dashboard.outValue")} value={money(v.out_30d_cents)} />
          </KpiRow>
          <Section title={t("dashboard.low")}>
            {v.low.length === 0 ? (
              <EmptyState title={t("dashboard.lowEmpty")} />
            ) : (
              <ListCard>
                {v.low.map((p) => (
                  <ListRow
                    key={p.id}
                    title={`${p.sku} · ${p.name}`}
                    meta={`${n(p.qty)} / ${n(p.min_qty)} ${p.unit}`}
                    right={
                      p.reorder_qty > 0 ? (
                        <Badge
                          label={t("dashboard.reorder", { qty: `${n(p.reorder_qty)} ${p.unit}` })}
                          tone="warning"
                        />
                      ) : undefined
                    }
                  />
                ))}
              </ListCard>
            )}
          </Section>
          {v.by_warehouse.length ? (
            <Section title={t("dashboard.byWarehouse")}>
              <Bars
                data={v.by_warehouse.map((w) => ({ label: w.name, value: w.value_cents }))}
                format={money}
              />
            </Section>
          ) : null}
        </>
      ) : null}
    </Page>
  );
}
