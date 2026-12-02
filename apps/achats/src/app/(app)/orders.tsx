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
  useOrg,
} from "@ra/kit";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { type OrderStatus, useOrders } from "@/features/api";
import { language } from "@/i18n";

export const ORDER_TONE: Record<OrderStatus, "neutral" | "warning" | "ok" | "danger" | "accent"> = {
  draft: "neutral",
  sent: "accent",
  partial: "warning",
  received: "ok",
  cancelled: "neutral",
};

/** Bons de commande (managers). */
export default function Orders() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const list = useOrders(can("manager"));
  if (!can("manager")) {
    return (
      <Page narrow>
        <PageHeader title={t("orders.title")} />
        <EmptyState title={t("kit.needRole", { role: t("kit.roleManager") })} />
      </Page>
    );
  }
  return (
    <Page narrow>
      <PageHeader title={t("orders.title")} subtitle={t("orders.subtitle")} />
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error} appKey="achats" />
      {list.data && list.data.length === 0 ? <EmptyState title={t("orders.empty")} /> : null}
      <ListCard>
        {(list.data ?? []).map((o) => (
          <ListRow
            key={o.id}
            title={`${o.number} · ${o.supplier_name}`}
            meta={[
              formatCents(o.total_cents, language),
              o.expected_on
                ? t("orders.expected", { date: formatDate(o.expected_on, language) })
                : "",
              o.late ? t("orders.late") : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            right={
              <Badge
                label={t(`orderStatus.${o.status}`)}
                tone={o.late ? "danger" : ORDER_TONE[o.status]}
              />
            }
            onPress={() => router.navigate(`/order/${o.id}` as never)}
          />
        ))}
      </ListCard>
    </Page>
  );
}
