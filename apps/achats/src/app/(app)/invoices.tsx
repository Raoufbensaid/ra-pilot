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
import { Button } from "@ra/ui";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useInvoiceStatus, useInvoices } from "@/features/api";
import { language } from "@/i18n";

/** Factures fournisseurs : à vérifier, valider, payer (admins), contester. */
export default function Invoices() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const list = useInvoices(can("manager"));
  const set = useInvoiceStatus();
  if (!can("manager")) {
    return (
      <Page narrow>
        <PageHeader title={t("invoices.title")} />
        <EmptyState title={t("kit.needRole", { role: t("kit.roleManager") })} />
      </Page>
    );
  }
  return (
    <Page narrow>
      <PageHeader title={t("invoices.title")} subtitle={t("invoices.subtitle")} />
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error ?? set.error} appKey="achats" />
      {list.data && list.data.length === 0 ? <EmptyState title={t("invoices.empty")} /> : null}
      <ListCard>
        {(list.data ?? []).map((i) => (
          <ListRow
            key={i.id}
            title={`${i.supplier_name} · ${i.number}`}
            meta={[
              formatDate(i.invoice_date, language),
              i.order_number ?? "",
              `${formatCents(i.amount_ht_cents, language)} HT`,
              i.due_date ? formatDate(i.due_date, language) : "",
              i.overdue ? t("invoices.overdue") : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            right={
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                <Badge
                  label={t(`invStatus.${i.status}`)}
                  tone={
                    i.status === "mismatch" || i.status === "disputed"
                      ? "danger"
                      : i.status === "paid"
                        ? "ok"
                        : i.overdue
                          ? "warning"
                          : "neutral"
                  }
                />
                <View style={{ flexDirection: "row" }}>
                  {["to_check", "mismatch", "disputed"].includes(i.status) ? (
                    <Button
                      variant="ghost"
                      label={t("invoices.approve")}
                      onPress={() => set.mutate({ id: i.id, status: "approved" })}
                    />
                  ) : null}
                  {i.status === "approved" && can("admin") ? (
                    <Button
                      variant="ghost"
                      label={t("invoices.pay")}
                      onPress={() => set.mutate({ id: i.id, status: "paid" })}
                    />
                  ) : null}
                  {i.status !== "paid" && i.status !== "disputed" ? (
                    <Button
                      variant="ghost"
                      label={t("invoices.dispute")}
                      onPress={() => set.mutate({ id: i.id, status: "disputed" })}
                    />
                  ) : null}
                </View>
              </View>
            }
          />
        ))}
      </ListCard>
    </Page>
  );
}
