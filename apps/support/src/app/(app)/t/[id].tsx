import {
  Badge,
  ErrorNotice,
  formatCents,
  formatDate,
  formatTime,
  Loading,
  Page,
  PageHeader,
  Section,
  SelectField,
  useMembers,
  useWide,
} from "@ra/kit";
import {
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  slaState,
  suggestArticles,
  suggestMacros,
} from "@ra/support-core";
import { Button, Card, Field, Notice, radius, space, Text, textStyles, useTheme } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, View } from "react-native";
import {
  publicUrl,
  type Ticket,
  useArticles,
  useCrmMatch,
  useMacros,
  useNewLink,
  useReply,
  useTicket,
  useToCrm,
  useUpdateTicket,
} from "@/features/api";
import { SLA_TONE } from "@/features/tones";
import { language } from "@/i18n";

function Conversation({ ticket }: { ticket: Ticket }) {
  const c = useTheme();
  const { t } = useTranslation();
  return (
    <View style={{ gap: space.sm }}>
      {ticket.messages.map((m) => {
        const mine = m.kind === "agent";
        return (
          <View
            key={m.id}
            style={{
              alignSelf: mine ? "flex-end" : "flex-start",
              maxWidth: "88%",
              backgroundColor: m.internal ? c.warningSoft : mine ? c.surface : c.background,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: m.internal ? c.warning : c.border,
              padding: space.sm,
              gap: 4,
            }}
          >
            <Text style={[textStyles.meta, { color: c.textSecondary }]}>
              {m.internal ? `${t("ticket.internal")} · ` : ""}
              {m.by || t("ticket.customer")} · {formatDate(m.at.slice(0, 10), language, false)}{" "}
              {formatTime(m.at, language)}
            </Text>
            <Text style={[textStyles.body, { color: c.text }]}>{m.body}</Text>
          </View>
        );
      })}
    </View>
  );
}

function Composer({ ticket }: { ticket: Ticket }) {
  const { t } = useTranslation();
  const c = useTheme();
  const reply = useReply();
  const macros = useMacros();
  const articles = useArticles();
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const lastCustomer =
    [...ticket.messages].reverse().find((m) => m.kind === "customer")?.body ?? "";
  const context = `${ticket.subject} ${lastCustomer}`;
  const macroHints = suggestMacros(context, macros.data ?? []);
  const articleHints = suggestArticles(
    context,
    (articles.data ?? []).filter((a) => a.published),
  );
  const send = (status: string | null) =>
    reply.mutate({ id: ticket.id, body, internal, status }, { onSuccess: () => setBody("") });

  if (ticket.status === "closed") return <Notice tone="info" text={t("errors.ticket_closed")} />;
  return (
    <Card>
      <View style={{ flexDirection: "row", gap: space.xs }}>
        <Button
          variant={internal ? "ghost" : "secondary"}
          label={t("ticket.reply")}
          onPress={() => setInternal(false)}
        />
        <Button
          variant={internal ? "secondary" : "ghost"}
          label={t("ticket.internal")}
          onPress={() => setInternal(true)}
        />
      </View>
      <Field
        label={internal ? t("ticket.note") : t("ticket.reply")}
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={10000}
      />
      {!internal && macroHints.length ? (
        <View style={{ gap: 4 }}>
          <Text style={[textStyles.kicker, { color: c.textSecondary }]}>{t("ticket.macros")}</Text>
          {macroHints.map((m) => (
            <Pressable
              key={m.id}
              onPress={() => setBody((b) => (b ? `${b}\n\n${m.body}` : m.body))}
              accessibilityRole="button"
            >
              <Text style={[textStyles.body, { color: c.accentEdge }]}>+ {m.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {!internal && articleHints.length ? (
        <View style={{ gap: 4 }}>
          <Text style={[textStyles.kicker, { color: c.textSecondary }]}>
            {t("ticket.articles")}
          </Text>
          {articleHints.map((a) => (
            <Pressable
              key={a.id}
              onPress={() => setBody((b) => `${b ? `${b}\n\n` : ""}${a.title}\n${a.body}`)}
              accessibilityRole="button"
            >
              <Text style={[textStyles.body, { color: c.accentEdge }]}>+ {a.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <ErrorNotice error={reply.error} appKey="support" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
        <Button
          label={t("ticket.send")}
          disabled={!body.trim()}
          loading={reply.isPending}
          onPress={() => send(null)}
        />
        {!internal ? (
          <Button
            variant="secondary"
            label={t("ticket.sendSolve")}
            disabled={!body.trim()}
            onPress={() => send("solved")}
          />
        ) : null}
      </View>
    </Card>
  );
}

function Side({ ticket }: { ticket: Ticket }) {
  const { t } = useTranslation();
  const c = useTheme();
  const members = useMembers();
  const update = useUpdateTicket();
  const crm = useCrmMatch(ticket.id);
  const toCrm = useToCrm();
  const newLink = useNewLink();
  const [link, setLink] = useState<string | null>(null);
  const patch = (p: Record<string, unknown>) => update.mutate({ id: ticket.id, patch: p });
  const NONE = "__none__";
  return (
    <View style={{ gap: space.sm }}>
      <Section title={t("ticket.properties")}>
        <Card>
          <SelectField
            label={t("ticket.status")}
            value={ticket.status}
            onChange={(v) => patch({ status: v })}
            options={STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))}
          />
          <SelectField
            label={t("ticket.priority")}
            value={ticket.priority}
            onChange={(v) => patch({ priority: v })}
            options={PRIORITIES.map((s) => ({ value: s, label: t(`priority.${s}`) }))}
          />
          <SelectField
            label={t("ticket.category")}
            value={ticket.category}
            onChange={(v) => patch({ category: v })}
            options={CATEGORIES.map((s) => ({ value: s, label: t(`category.${s}`) }))}
          />
          <SelectField
            label={t("ticket.assignee")}
            value={ticket.assignee ?? NONE}
            onChange={(v) => patch({ assignee: v === NONE ? "" : v })}
            options={[
              { value: NONE, label: t("ticket.nobody") },
              ...(members.data ?? []).map((m) => ({ value: m.user_id, label: m.label })),
            ]}
          />
          {ticket.sla_due_at && !ticket.first_response_at ? (
            <Text style={[textStyles.meta, { color: c.textSecondary }]}>
              {t("ticket.due", {
                date: `${formatDate(ticket.sla_due_at.slice(0, 10), language)} ${formatTime(ticket.sla_due_at, language)}`,
              })}
            </Text>
          ) : null}
          {ticket.csat ? (
            <Text style={[textStyles.label, { color: c.text }]}>
              {t("ticket.csat", { score: ticket.csat })}
              {ticket.csat_comment ? ` · ${ticket.csat_comment}` : ""}
            </Text>
          ) : null}
          <ErrorNotice error={update.error} appKey="support" />
        </Card>
      </Section>

      {ticket.requester_email ? (
        <Section title={t("ticket.crm")}>
          <Card>
            {crm.data ? (
              <Text style={[textStyles.body, { color: c.text }]}>
                {t("ticket.crmKnown", {
                  name: [crm.data.name, crm.data.company].filter(Boolean).join(" · "),
                  deals: crm.data.open_deals,
                  won: formatCents(crm.data.won_cents, language),
                })}
              </Text>
            ) : (
              <>
                <Text style={[textStyles.body, { color: c.textSecondary }]}>
                  {t("ticket.crmUnknown")}
                </Text>
                <ErrorNotice error={toCrm.error} appKey="support" />
                <Button
                  variant="secondary"
                  label={t("ticket.crmAdd")}
                  loading={toCrm.isPending}
                  onPress={() => toCrm.mutate(ticket.id)}
                />
              </>
            )}
          </Card>
        </Section>
      ) : null}

      <Section title={t("ticket.link")}>
        <Card>
          <Text style={[textStyles.meta, { color: c.textSecondary }]}>{t("ticket.linkHint")}</Text>
          {link ? (
            <Text selectable style={[textStyles.body, { color: c.text }]}>
              {link}
            </Text>
          ) : null}
          <Button
            variant="secondary"
            label={t("ticket.linkCreate")}
            loading={newLink.isPending}
            onPress={() =>
              newLink.mutate(ticket.id, { onSuccess: (tok) => setLink(publicUrl(`/s/${tok}`)) })
            }
          />
        </Card>
      </Section>

      {ticket.history.length ? (
        <Section title={t("ticket.history")}>
          <Card>
            {ticket.history.map((h) => (
              <Pressable key={h.id} onPress={() => router.navigate(`/t/${h.id}` as never)}>
                <Text style={[textStyles.body, { color: c.text }]}>
                  n° {h.number} · {h.subject} · {t(`status.${h.status}`)}
                </Text>
              </Pressable>
            ))}
          </Card>
        </Section>
      ) : null}

      <Section title={t("ticket.docs")}>
        <Card>
          <Text style={[textStyles.body, { color: c.text }]}>
            {t("ticket.docsCount", { count: ticket.docs })}
          </Text>
          {Platform.OS === "web" ? (
            <Button
              variant="ghost"
              label="Ra Docs →"
              onPress={() => window.location.assign("/docs")}
            />
          ) : null}
        </Card>
      </Section>
    </View>
  );
}

/** Une demande : conversation, réponse avec suggestions, suivi, Ra CRM. */
export default function TicketPage() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useTicket(String(id));
  const wide = useWide();
  if (q.isLoading) return <Loading />;
  if (!q.data)
    return (
      <Page>
        <ErrorNotice error={q.error} appKey="support" />
      </Page>
    );
  const x = q.data;
  const sla =
    x.status === "solved" || x.status === "closed"
      ? "none"
      : slaState(x.sla_due_at, x.first_response_at, new Date().toISOString());
  return (
    <Page>
      <PageHeader
        title={`n° ${x.number} · ${x.subject}`}
        subtitle={[
          x.requester_name,
          x.requester_email,
          t(`channel.${x.channel}`),
          t(`category.${x.category}`),
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <Button
            variant="ghost"
            label={`← ${t("ticket.back")}`}
            onPress={() => router.navigate("/" as never)}
          />
        }
      />
      <View style={{ flexDirection: "row", gap: space.xs, flexWrap: "wrap" }}>
        <Badge label={t(`status.${x.status}`)} tone="accent" />
        <Badge
          label={t(`priority.${x.priority}`)}
          tone={x.priority === "urgent" ? "danger" : x.priority === "high" ? "warning" : "neutral"}
        />
        {sla !== "none" ? <Badge label={t(`sla.${sla}`)} tone={SLA_TONE[sla]} /> : null}
      </View>
      <View
        style={{ flexDirection: wide ? "row" : "column", gap: space.md, alignItems: "flex-start" }}
      >
        <View
          style={{ flex: wide ? 2 : undefined, width: wide ? undefined : "100%", gap: space.md }}
        >
          <Conversation ticket={x} />
          <Composer ticket={x} />
        </View>
        <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : "100%" }}>
          <Side ticket={x} />
        </View>
      </View>
    </Page>
  );
}
