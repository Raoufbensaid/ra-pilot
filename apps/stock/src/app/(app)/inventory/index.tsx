import {
  Badge,
  ErrorNotice,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  SelectField,
  useOrg,
} from "@ra/kit";
import { Button, Card } from "@ra/ui";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useInventories, useStartInventory, useWarehouses } from "@/features/api";
import { language } from "@/i18n";

/** Liste des inventaires ; en démarrer un (managers). */
export default function Inventories() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const list = useInventories();
  const warehouses = useWarehouses();
  const start = useStartInventory();
  const [wh, setWh] = useState<string | null>(null);
  return (
    <Page narrow>
      <PageHeader title={t("inventory.title")} subtitle={t("inventory.subtitle")} />
      {can("manager") ? (
        <Card>
          <SelectField
            label={t("movements.warehouse")}
            value={wh}
            onChange={setWh}
            options={(warehouses.data ?? [])
              .filter((w) => !w.archived)
              .map((w) => ({ value: w.id, label: w.name }))}
          />
          <ErrorNotice error={start.error} appKey="stock" />
          <Button
            label={t("inventory.start")}
            disabled={!wh}
            loading={start.isPending}
            onPress={() =>
              wh &&
              start.mutate(wh, { onSuccess: (id) => router.navigate(`/inventory/${id}` as never) })
            }
          />
        </Card>
      ) : null}
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error} appKey="stock" />
      <ListCard>
        {(list.data ?? []).map((i) => (
          <ListRow
            key={i.id}
            title={i.warehouse}
            meta={new Date(i.started_at).toLocaleDateString(language)}
            right={
              <Badge
                label={t(`inventory.${i.status}`)}
                tone={i.status === "open" ? "warning" : "ok"}
              />
            }
            onPress={() => router.navigate(`/inventory/${i.id}` as never)}
          />
        ))}
      </ListCard>
    </Page>
  );
}
