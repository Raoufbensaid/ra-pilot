/**
 * Ra Analytics, dans Ra Pilot : chiffres de toutes les apps de l'organisation,
 * comparés à la période précédente, points à retenir et réponses aux
 * questions, tous calculés à partir des données réelles (aucune IA payante).
 */
import {
  type AnalyticsData,
  answer,
  csvRows,
  insights,
  type Metric,
  metrics,
  type Preset,
  periodOf,
} from "@ra/analytics";
import { RA_APPS } from "@ra/apps";
import {
  Bars,
  Chips,
  callRpc,
  downloadCsv,
  ErrorNotice,
  formatCents,
  formatMinutes,
  Kpi,
  KpiRow,
  Loading,
  OrgProvider,
  Section,
  SelectField,
  toCsv,
  todayIso,
  useKitClient,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { Page } from "@/features/shell/page";
import { language } from "@/i18n";

function useFormat() {
  return (unit: Metric["unit"], v: number) =>
    unit === "cents"
      ? formatCents(v, language)
      : unit === "minutes"
        ? formatMinutes(v, language)
        : String(v);
}

function Reimbursements() {
  const { t } = useTranslation();
  const client = useKitClient();
  const q = useQuery({
    queryKey: ["pilot", "reimbursements"],
    queryFn: () =>
      callRpc<{ owed_cents: number; pending_cents: number; paid_month_cents: number }>(
        client,
        "expense",
        "my_reimbursements",
      ),
    retry: false,
  });
  const r = q.data;
  if (!r || (!r.owed_cents && !r.pending_cents && !r.paid_month_cents)) return null;
  return (
    <Section title={t("analytics.reimbursements")}>
      <KpiRow>
        <Kpi
          label={t("analytics.owed")}
          value={formatCents(r.owed_cents, language)}
          tone={r.owed_cents ? "accent" : "neutral"}
        />
        <Kpi label={t("analytics.pending")} value={formatCents(r.pending_cents, language)} />
        <Kpi label={t("analytics.paidMonth")} value={formatCents(r.paid_month_cents, language)} />
      </KpiRow>
    </Section>
  );
}

function Ask({ data }: { data: AnalyticsData }) {
  const { t } = useTranslation();
  const c = useTheme();
  const fmt = useFormat();
  const [q, setQ] = useState("");
  const [reply, setReply] = useState<string | null>(null);
  const run = () => {
    const a = answer(q, data);
    if (!a) return setReply(t("analytics.unknown"));
    setReply(
      t("analytics.answer", {
        metric: t(`analytics.metric.${a.metric}`),
        value: fmt(a.unit, a.cur),
        prev: fmt(a.unit, a.prev),
        change: a.change === null ? "" : `, ${a.change > 0 ? "+" : ""}${a.change} %`,
      }),
    );
  };
  return (
    <Section title={t("analytics.ask")}>
      <Card>
        <Field
          label={t("analytics.askPlaceholder")}
          value={q}
          onChangeText={setQ}
          onSubmitEditing={run}
          maxLength={200}
        />
        <Button
          variant="secondary"
          label={t("analytics.askButton")}
          disabled={!q.trim()}
          onPress={run}
        />
        {reply ? <Text style={[textStyles.body, { color: c.text }]}>{reply}</Text> : null}
      </Card>
    </Section>
  );
}

function Board() {
  const { t } = useTranslation();
  const c = useTheme();
  const client = useKitClient();
  const fmt = useFormat();
  const { orgs, org, setOrgId, can } = useOrg();
  const [preset, setPreset] = useState<Preset>("30d");
  const p = periodOf(preset, todayIso());
  const manager = can("manager");

  // Les automatisations en attente (Ra Flow) reprennent à l'ouverture du tableau de bord.
  useEffect(() => {
    if (org) callRpc(client, "flow", "tick", { p_org: org.id }).catch(() => undefined);
  }, [client, org]);

  const q = useQuery({
    queryKey: ["pilot", "analytics", org?.id, p.from, p.to],
    enabled: Boolean(org) && manager,
    queryFn: () =>
      callRpc<AnalyticsData>(client, "pilot", "analytics", {
        p_org: org?.id,
        p_from: p.from,
        p_to: p.to,
      }),
  });
  const data = q.data;
  const list = data ? metrics(data) : [];
  const notes = data ? insights(data) : [];
  const byApp = new Map<string, number>();
  for (const w of data?.weekly ?? []) byApp.set(w.app, (byApp.get(w.app) ?? 0) + w.count);
  const appName = (id: string) => RA_APPS.find((a) => a.id === id)?.name ?? id;

  const exportCsv = () => {
    if (!data) return;
    const rows = csvRows(data, (k) => t(`analytics.metric.${k}`));
    void downloadCsv(
      `ra-analytics-${p.from}-${p.to}.csv`,
      toCsv(t("analytics.csvHeader").split(","), rows),
    );
  };

  return (
    <>
      {orgs.length > 1 ? (
        <SelectField
          label={t("analytics.org")}
          value={org?.id ?? null}
          onChange={setOrgId}
          options={orgs.map((o) => ({ value: o.id, label: o.name }))}
        />
      ) : null}
      <Reimbursements />
      {!manager ? <Notice tone="info" text={t("analytics.managerOnly")} /> : null}
      {manager ? (
        <>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: space.sm,
            }}
          >
            <Chips
              value={preset}
              onChange={setPreset}
              options={(["7d", "30d", "90d", "month"] as const).map((v) => ({
                value: v,
                label: t(`analytics.periods.${v}`),
              }))}
            />
            {list.length ? (
              <Button variant="secondary" label={t("analytics.export")} onPress={exportCsv} />
            ) : null}
          </View>
          {q.isLoading ? <Loading /> : null}
          <ErrorNotice error={q.error} />
          {data && !list.length ? <Notice tone="info" text={t("analytics.empty")} /> : null}
          {list.length ? (
            <KpiRow>
              {list.map((m) => (
                <Kpi
                  key={m.key}
                  label={t(`analytics.metric.${m.key}`)}
                  value={fmt(m.unit, m.cur)}
                  hint={`${m.change === null ? t("analytics.noChange") : `${m.change > 0 ? "+" : ""}${m.change} %`} · ${t(
                    "analytics.vsPrev",
                    {
                      value: fmt(m.unit, m.prev),
                    },
                  )}`}
                  tone={
                    m.change === null || m.upIsGood === null || Math.abs(m.change) < 10
                      ? "neutral"
                      : m.change > 0 === m.upIsGood
                        ? "ok"
                        : "warning"
                  }
                />
              ))}
            </KpiRow>
          ) : null}
          {data ? (
            <Section title={t("analytics.insights")}>
              <Card>
                <Text style={[textStyles.meta, { color: c.textFaint }]}>
                  {t("analytics.insightsHint")}
                </Text>
                {(notes.length ? notes : null)?.map((n) => (
                  <Text
                    key={`${n.key}-${n.params.metric ?? ""}`}
                    style={[textStyles.body, { color: n.tone === "bad" ? c.danger : c.text }]}
                  >
                    •{" "}
                    {t(`analytics.${n.key}`, {
                      ...n.params,
                      metric: n.params.metric ? t(`analytics.metric.${n.params.metric}`) : "",
                    })}
                  </Text>
                )) ?? (
                  <Text style={[textStyles.body, { color: c.textSecondary }]}>
                    {t("analytics.none")}
                  </Text>
                )}
              </Card>
            </Section>
          ) : null}
          {data ? <Ask data={data} /> : null}
          {byApp.size ? (
            <Section title={t("analytics.activity")}>
              <Card>
                <Bars
                  data={[...byApp.entries()]
                    .sort((a, b) => b[1] - a[1])
                    .map(([app, n]) => ({ label: appName(app), value: n }))}
                  format={String}
                />
              </Card>
            </Section>
          ) : null}
        </>
      ) : null}
    </>
  );
}

export default function AnalyticsPage() {
  const { t } = useTranslation();
  const c = useTheme();
  return (
    <Page>
      <View style={{ gap: space.xs }}>
        <Text style={[textStyles.display, { color: c.text }]} accessibilityRole="header">
          {t("analytics.title")}
        </Text>
        <Text style={[textStyles.body, { color: c.textSecondary }]}>{t("analytics.subtitle")}</Text>
      </View>
      <OrgProvider>
        <Board />
      </OrgProvider>
    </Page>
  );
}
