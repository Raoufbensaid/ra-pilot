import {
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
  useOrg,
} from "@ra/kit";
import { Button, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { Redirect } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useSaveRequest, useStats, useSuggestions } from "@/features/api";
import { language } from "@/i18n";

/** Tableau de bord des achats (managers) ; un membre va à ses demandes. */
export default function Dashboard() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const year = new Date().getFullYear();
  const stats = useStats(year, can("manager"));
  const reorder = useSuggestions(can("manager"));
  const create = useSaveRequest();
  const [done, setDone] = useState(false);
  if (!can("manager")) return <Redirect href="/requests" />;
  const s = stats.data;
  const money = (v: number) => formatCents(v, language);
  const restock = () => {
    const list = reorder.data ?? [];
    if (!list.length) return;
    create.mutate(
      {
        id: null,
        data: {
          title: t("dashboard.reorder"),
          category: "Réassort",
          source: "Ra Stock",
          lines: list.map((p) => ({
            product_id: p.product_id,
            label: `${p.sku} · ${p.name}`,
            qty: p.reorder_qty,
            unit_cents: p.cost_cents,
          })),
        },
      },
      { onSuccess: () => setDone(true) },
    );
  };
  return (
    <Page>
      <PageHeader title={t("dashboard.title")} subtitle={t("dashboard.subtitle")} />
      {stats.isLoading ? <Loading /> : null}
      <ErrorNotice error={stats.error ?? reorder.error ?? create.error} appKey="achats" />
      {s ? (
        <>
          <KpiRow>
            <Kpi label={t("dashboard.spend")} value={money(s.spend_cents)} tone="accent" />
            <Kpi label={t("dashboard.openOrders")} value={String(s.open_orders)} />
            <Kpi
              label={t("dashboard.late")}
              value={String(s.late_orders)}
              tone={s.late_orders ? "warning" : "neutral"}
            />
            <Kpi
              label={t("dashboard.pending")}
              value={String(s.requests_pending)}
              tone={s.requests_pending ? "warning" : "neutral"}
            />
          </KpiRow>
          <KpiRow>
            <Kpi label={t("dashboard.toPay")} value={money(s.invoices_to_pay_cents)} />
            <Kpi
              label={t("dashboard.mismatch")}
              value={String(s.invoices_mismatch)}
              tone={s.invoices_mismatch ? "danger" : "neutral"}
            />
          </KpiRow>
          {s.budgets.length ? (
            <Section title={t("dashboard.budgets")}>
              {s.budgets.map((b) => {
                const pct =
                  b.budget_cents > 0
                    ? Math.min(100, Math.round((b.spent_cents / b.budget_cents) * 100))
                    : 0;
                return (
                  <View key={b.category} style={{ gap: 4 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text style={[textStyles.body, { color: c.text }]}>{b.category}</Text>
                      <Text style={[textStyles.meta, { color: c.textSecondary }]}>
                        {t("dashboard.budgetLine", {
                          spent: money(b.spent_cents),
                          budget: money(b.budget_cents),
                        })}
                      </Text>
                    </View>
                    <View
                      style={{
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: c.background,
                        overflow: "hidden",
                      }}
                    >
                      <View
                        style={{
                          height: 6,
                          width: `${pct}%`,
                          backgroundColor: b.spent_cents > b.budget_cents ? c.danger : c.accentEdge,
                        }}
                      />
                    </View>
                  </View>
                );
              })}
            </Section>
          ) : null}
          {s.by_supplier.length ? (
            <Section title={t("dashboard.bySupplier")}>
              <Bars
                data={s.by_supplier.map((x) => ({ label: x.name, value: x.cents }))}
                format={money}
              />
            </Section>
          ) : null}
        </>
      ) : null}
      <Section title={t("dashboard.reorder")}>
        {(reorder.data ?? []).length === 0 ? (
          <EmptyState title={t("dashboard.reorderEmpty")} />
        ) : (
          <View style={{ gap: space.sm }}>
            <ListCard>
              {(reorder.data ?? []).map((p) => (
                <ListRow
                  key={p.product_id}
                  title={`${p.sku} · ${p.name}`}
                  meta={`${p.qty} / ${p.min_qty} ${p.unit} · ${p.supplier_name || "—"}`}
                  right={
                    <Text style={[textStyles.label, { color: c.text }]}>
                      +{p.reorder_qty} {p.unit}
                    </Text>
                  }
                />
              ))}
            </ListCard>
            {done ? (
              <Notice text={t("dashboard.reorderDone")} />
            ) : (
              <Button
                label={t("dashboard.reorderCreate")}
                onPress={restock}
                loading={create.isPending}
              />
            )}
          </View>
        )}
      </Section>
    </Page>
  );
}
