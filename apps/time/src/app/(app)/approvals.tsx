import {
  EmptyState,
  ErrorNotice,
  formatDate,
  formatMinutes,
  Loading,
  Page,
  PageHeader,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, space, Text, textStyles, useTheme } from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { type Pending, useDecide, usePending } from "@/features/api";
import { language } from "@/i18n";

function PendingCard({ item }: { item: Pending }) {
  const { t } = useTranslation();
  const c = useTheme();
  const decide = useDecide();
  const [comment, setComment] = useState("");
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <Text style={[textStyles.label, { color: c.text }]}>{item.label}</Text>
        <Text style={[textStyles.meta, { color: c.textFaint }]}>
          {t("approvals.weekOf", { date: formatDate(item.week_start, language) })}
        </Text>
      </View>
      <Text style={[textStyles.body, { color: c.textSecondary }]}>
        {t("sheet.worked")} {formatMinutes(item.worked_min, language)} · {t("sheet.overtime")}{" "}
        {formatMinutes(item.overtime_min, language)} · {t("sheet.absent")}{" "}
        {formatMinutes(item.absence_min, language)}
      </Text>
      <Field
        label={t("approvals.comment")}
        value={comment}
        onChangeText={setComment}
        maxLength={1000}
      />
      <ErrorNotice error={decide.error} appKey="time" />
      <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
        <View style={{ flexGrow: 1, flexBasis: 140 }}>
          <Button
            label={t("approvals.approve")}
            loading={decide.isPending && decide.variables?.approve === true}
            onPress={() => decide.mutate({ id: item.id, approve: true, comment })}
          />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 140 }}>
          <Button
            variant="secondary"
            label={t("approvals.reject")}
            loading={decide.isPending && decide.variables?.approve === false}
            onPress={() => decide.mutate({ id: item.id, approve: false, comment })}
          />
        </View>
      </View>
    </Card>
  );
}

/** Semaines envoyées par l'équipe, à valider (managers). */
export default function Approvals() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const pending = usePending(can("manager"));
  return (
    <Page narrow>
      <PageHeader title={t("approvals.title")} subtitle={t("approvals.subtitle")} />
      {!can("manager") ? (
        <EmptyState title={t("kit.needRole", { role: t("kit.roleManager") })} />
      ) : null}
      {pending.isLoading ? <Loading /> : null}
      <ErrorNotice error={pending.error} appKey="time" />
      {pending.data && pending.data.length === 0 ? (
        <EmptyState title={t("approvals.empty")} body={t("approvals.emptyBody")} />
      ) : null}
      {(pending.data ?? []).map((p) => (
        <PendingCard key={p.id} item={p} />
      ))}
    </Page>
  );
}
