import {
  Badge,
  EmptyState,
  ErrorNotice,
  formatDate,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
} from "@ra/kit";
import { Button, space } from "@ra/ui";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useApprovals, useDecide, useTick } from "@/features/api";
import { language } from "@/i18n";

/** Validations demandées par les flux. */
export default function Approvals() {
  const { t } = useTranslation();
  useTick();
  const list = useApprovals();
  const decide = useDecide();
  return (
    <Page narrow>
      <PageHeader title={t("approvals.title")} subtitle={t("approvals.subtitle")} />
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error ?? decide.error} appKey="flow" />
      {list.data && !list.data.length ? <EmptyState title={t("approvals.empty")} /> : null}
      {(list.data ?? []).length ? (
        <ListCard>
          {(list.data ?? []).map((a) => (
            <ListRow
              key={a.id}
              title={a.title}
              meta={[
                a.workflow,
                formatDate(a.created_at.slice(0, 10), language),
                a.decided_at
                  ? t("approvals.decided", {
                      who: a.decided_by,
                      date: formatDate(a.decided_at.slice(0, 10), language),
                    })
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
              right={
                a.status === "pending" ? (
                  <View style={{ flexDirection: "row", gap: space.xs }}>
                    <Button
                      label={t("approvals.approve")}
                      onPress={() => decide.mutate({ id: a.id, approve: true })}
                    />
                    <Button
                      variant="ghost"
                      label={t("approvals.reject")}
                      onPress={() => decide.mutate({ id: a.id, approve: false })}
                    />
                  </View>
                ) : (
                  <Badge
                    label={t(`approvals.status.${a.status}`)}
                    tone={a.status === "approved" ? "ok" : "neutral"}
                  />
                )
              }
            />
          ))}
        </ListCard>
      ) : null}
    </Page>
  );
}
