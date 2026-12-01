import {
  Badge,
  Chips,
  DateField,
  EmptyState,
  ErrorNotice,
  formatDate,
  isIsoDate,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  Section,
  SelectField,
  useOrg,
} from "@ra/kit";
import { LEAVE_KINDS, type LeaveKind, workingDays } from "@ra/rh-core";
import { Button, Card, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import {
  type Leave,
  useCancelLeave,
  useDecideLeave,
  useLeaves,
  useRequestLeave,
} from "@/features/api";
import { language } from "@/i18n";

const TONE = {
  pending: "warning",
  approved: "ok",
  rejected: "danger",
  cancelled: "neutral",
} as const;

function Decide({ leave }: { leave: Leave }) {
  const { t } = useTranslation();
  const decide = useDecideLeave();
  const [comment, setComment] = useState("");
  return (
    <View style={{ gap: space.sm, paddingBottom: space.md }}>
      <Field
        label={t("leave.comment")}
        value={comment}
        onChangeText={setComment}
        maxLength={1000}
      />
      <ErrorNotice error={decide.error} appKey="rh" />
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button
          label={t("leave.approve")}
          loading={decide.isPending}
          onPress={() => decide.mutate({ id: leave.id, approve: true, comment })}
        />
        <Button
          variant="secondary"
          label={t("leave.reject")}
          disabled={decide.isPending}
          onPress={() => decide.mutate({ id: leave.id, approve: false, comment })}
        />
      </View>
    </View>
  );
}

/** Demandes de congé : les miennes, celles à valider (managers), toutes. */
export default function LeaveScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const list = useLeaves();
  const request = useRequestLeave();
  const cancel = useCancelLeave();
  const [tab, setTab] = useState<"mine" | "todo" | "all">(can("manager") ? "todo" : "mine");
  const [kind, setKind] = useState<LeaveKind>("paid");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [halfStart, setHalfStart] = useState(false);
  const [halfEnd, setHalfEnd] = useState(false);
  const [reason, setReason] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const preview =
    isIsoDate(start) && isIsoDate(end) ? workingDays(start, end, { halfStart, halfEnd }) : null;

  const send = () => {
    setSent(false);
    if (!isIsoDate(start) || !isIsoDate(end) || end < start)
      return setError(t("errors.invalid_dates"));
    setError(null);
    request.mutate(
      { kind, start_date: start, end_date: end, half_start: halfStart, half_end: halfEnd, reason },
      {
        onSuccess: () => {
          setSent(true);
          setReason("");
        },
      },
    );
  };

  const all = list.data ?? [];
  const shown =
    tab === "mine"
      ? all.filter((l) => l.mine)
      : tab === "todo"
        ? all.filter((l) => l.status === "pending" && !l.mine)
        : all;

  return (
    <Page narrow>
      <PageHeader title={t("leave.title")} subtitle={t("leave.subtitle")} />
      <Section title={t("leave.request")}>
        <Card>
          <SelectField<LeaveKind>
            label={t("leave.kind")}
            value={kind}
            onChange={setKind}
            options={LEAVE_KINDS.map((k) => ({ value: k, label: t(`leaveKind.${k}`) }))}
          />
          <DateField label={t("leave.start")} value={start} onChange={setStart} />
          <DateField label={t("leave.end")} value={end} onChange={setEnd} />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: halfStart }}
            onPress={() => setHalfStart(!halfStart)}
          >
            <Text style={[textStyles.body, { color: c.text }]}>
              {halfStart ? "☑" : "☐"} {t("leave.halfStart")}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: halfEnd }}
            onPress={() => setHalfEnd(!halfEnd)}
          >
            <Text style={[textStyles.body, { color: c.text }]}>
              {halfEnd ? "☑" : "☐"} {t("leave.halfEnd")}
            </Text>
          </Pressable>
          <Field
            label={t("leave.reason")}
            value={reason}
            onChangeText={setReason}
            maxLength={1000}
          />
          {preview !== null ? (
            <Text style={[textStyles.meta, { color: c.textSecondary }]}>
              {t("leave.days", { count: preview })}
            </Text>
          ) : null}
          {error ? <Notice tone="error" text={error} /> : null}
          {sent ? <Notice text={t("leave.sent")} /> : null}
          <ErrorNotice error={request.error} appKey="rh" />
          <Button label={t("leave.send")} onPress={send} loading={request.isPending} />
        </Card>
      </Section>

      <Chips
        value={tab}
        onChange={setTab}
        options={[
          { value: "mine" as const, label: t("leave.mine") },
          ...(can("manager")
            ? [
                { value: "todo" as const, label: t("leave.toApprove") },
                { value: "all" as const, label: t("leave.all") },
              ]
            : []),
        ]}
      />
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error ?? cancel.error} appKey="rh" />
      {list.data && shown.length === 0 ? <EmptyState title={t("leave.empty")} /> : null}
      {shown.length ? (
        <ListCard>
          {shown.map((l) => (
            <View key={l.id}>
              <ListRow
                title={`${l.mine ? "" : `${l.name} · `}${t(`leaveKind.${l.kind}`)}`}
                meta={[
                  `${formatDate(l.start_date, language)} → ${formatDate(l.end_date, language)}`,
                  t("leave.days", { count: Number(l.days) }),
                  l.reason,
                  l.comment,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                right={
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <Badge label={t(`leaveStatus.${l.status}`)} tone={TONE[l.status]} />
                    {l.mine &&
                    (l.status === "pending" ||
                      (l.status === "approved" && l.start_date > today)) ? (
                      <Button
                        variant="ghost"
                        label={t("leave.cancel")}
                        onPress={() => cancel.mutate(l.id)}
                      />
                    ) : null}
                  </View>
                }
              />
              {can("manager") && !l.mine && l.status === "pending" ? <Decide leave={l} /> : null}
            </View>
          ))}
        </ListCard>
      ) : null}
    </Page>
  );
}
