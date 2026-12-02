import {
  Badge,
  Chips,
  EmptyState,
  ErrorNotice,
  formatDate,
  Kpi,
  KpiRow,
  ListCard,
  ListRow,
  Loading,
  matches,
  Page,
  PageHeader,
  SearchBox,
  Section,
  SelectField,
} from "@ra/kit";
import { classify, slaState } from "@ra/support-core";
import { Button, Card, Field, space, Text, textStyles, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useCreateTicket, useStats, useTickets } from "@/features/api";
import { PRIORITY_TONE, SLA_TONE } from "@/features/tones";
import { language } from "@/i18n";

type Scope = "open" | "mine" | "unassigned" | "solved" | "all";

function NewTicket() {
  const { t } = useTranslation();
  const c = useTheme();
  const create = useCreateTicket();
  const [f, setF] = useState({
    subject: "",
    body: "",
    requester_name: "",
    requester_email: "",
    channel: "phone",
  });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const guess = classify(f.subject, f.body);
  return (
    <Section title={t("inbox.new")}>
      <Card>
        <Field
          label={t("inbox.subject")}
          value={f.subject}
          onChangeText={(v) => set({ subject: v })}
          maxLength={300}
        />
        <Field
          label={t("inbox.body")}
          value={f.body}
          onChangeText={(v) => set({ body: v })}
          multiline
          maxLength={10000}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          <View style={{ flexGrow: 1, flexBasis: 180 }}>
            <Field
              label={t("inbox.name")}
              value={f.requester_name}
              onChangeText={(v) => set({ requester_name: v })}
              maxLength={200}
            />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 180 }}>
            <Field
              label={t("inbox.email")}
              value={f.requester_email}
              onChangeText={(v) => set({ requester_email: v })}
              keyboardType="email-address"
              autoCapitalize="none"
              maxLength={200}
            />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 160 }}>
            <SelectField
              label={t("inbox.channelField")}
              value={f.channel}
              onChange={(v) => set({ channel: v })}
              options={(["phone", "email", "chat", "internal"] as const).map((x) => ({
                value: x,
                label: t(`channel.${x}`),
              }))}
            />
          </View>
        </View>
        {f.subject || f.body ? (
          <Text style={[textStyles.meta, { color: c.textSecondary }]}>
            {t("inbox.autoHint", {
              category: t(`category.${guess.category}`),
              priority: t(`priority.${guess.priority}`),
            })}
          </Text>
        ) : null}
        <ErrorNotice error={create.error} appKey="support" />
        <Button
          label={t("inbox.create")}
          disabled={!f.subject.trim() || !f.body.trim()}
          loading={create.isPending}
          onPress={() =>
            create.mutate(f, { onSuccess: (id) => router.navigate(`/t/${id}` as never) })
          }
        />
      </Card>
    </Section>
  );
}

/** Boîte de réception de l'équipe. */
export default function Inbox() {
  const { t } = useTranslation();
  const [scope, setScope] = useState<Scope>("open");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const list = useTickets(scope);
  const stats = useStats();
  const now = new Date().toISOString();
  const rows = (list.data ?? []).filter((x) =>
    matches(`${x.number} ${x.subject} ${x.requester_name} ${x.requester_email}`, query),
  );
  const s = stats.data;
  return (
    <Page>
      <PageHeader
        title={t("inbox.title")}
        subtitle={t("inbox.subtitle")}
        actions={
          <Button
            label={adding ? t("kit.close") : t("inbox.new")}
            onPress={() => setAdding(!adding)}
          />
        }
      />
      {s ? (
        <KpiRow>
          <Kpi label={t("inbox.open")} value={String(s.open)} tone="accent" />
          <Kpi
            label={t("inbox.unassigned")}
            value={String(s.unassigned)}
            tone={s.unassigned ? "warning" : "neutral"}
          />
          <Kpi
            label={t("inbox.breached")}
            value={String(s.breached)}
            tone={s.breached ? "danger" : "neutral"}
          />
          <Kpi label={t("inbox.csat")} value={s.csat === null ? "—" : `${s.csat}/5`} />
        </KpiRow>
      ) : null}
      {adding ? <NewTicket /> : null}
      <Chips
        value={scope}
        onChange={setScope}
        options={(["open", "mine", "unassigned", "solved", "all"] as const).map((v) => ({
          value: v,
          label: t(`inbox.scopes.${v}`),
        }))}
      />
      <SearchBox value={query} onChange={setQuery} />
      {list.isLoading ? <Loading /> : null}
      <ErrorNotice error={list.error ?? stats.error} appKey="support" />
      {list.data && rows.length === 0 ? <EmptyState title={t("inbox.empty")} /> : null}
      {rows.length ? (
        <ListCard>
          {rows.map((x) => {
            const sla =
              x.status === "solved" || x.status === "closed"
                ? "none"
                : slaState(x.sla_due_at, x.first_response_at, now);
            return (
              <ListRow
                key={x.id}
                title={`n° ${x.number} · ${x.subject}`}
                meta={[
                  x.requester_name || x.requester_email,
                  t(`category.${x.category}`),
                  t(`channel.${x.channel}`),
                  x.assignee_label,
                  formatDate(x.updated_at.slice(0, 10), language, false),
                  x.last_kind === "customer" && x.status !== "new" ? t("inbox.waiting") : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                right={
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <Badge
                      label={t(`status.${x.status}`)}
                      tone={x.status === "new" ? "accent" : "neutral"}
                    />
                    {x.priority !== "normal" ? (
                      <Badge label={t(`priority.${x.priority}`)} tone={PRIORITY_TONE[x.priority]} />
                    ) : null}
                    {sla === "soon" || sla === "breached" ? (
                      <Badge label={t(`sla.${sla}`)} tone={SLA_TONE[sla]} />
                    ) : null}
                  </View>
                }
                onPress={() => router.navigate(`/t/${x.id}` as never)}
              />
            );
          })}
        </ListCard>
      ) : null}
    </Page>
  );
}
