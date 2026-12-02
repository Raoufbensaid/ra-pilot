import { TEMPLATES } from "@ra/flow-core";
import {
  Badge,
  ErrorNotice,
  formatDate,
  formatTime,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  Section,
} from "@ra/kit";
import { Button, Card, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useDeleteWorkflow, useRunNow, useRuns, useSetActive, useWorkflows } from "@/features/api";
import { WorkflowEditor } from "@/features/editor";
import { RUN_TONE } from "@/features/tones";
import { language } from "@/i18n";

function Controls({ id, active }: { id: string; active: boolean }) {
  const { t } = useTranslation();
  const c = useTheme();
  const setActive = useSetActive();
  const remove = useDeleteWorkflow();
  const run = useRunNow();
  const runs = useRuns(id, true);
  const [payload, setPayload] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  return (
    <View style={{ gap: space.md }}>
      <Card>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
          <Button
            variant={active ? "secondary" : "primary"}
            label={active ? t("edit.deactivate") : t("edit.activate")}
            loading={setActive.isPending}
            onPress={() => setActive.mutate({ id, active: !active })}
          />
          <Button
            variant="ghost"
            label={t("edit.delete")}
            onPress={() => remove.mutate(id, { onSuccess: () => router.navigate("/" as never) })}
          />
        </View>
        <Field
          label={t("edit.testPayload")}
          value={payload}
          onChangeText={setPayload}
          multiline
          maxLength={5000}
        />
        {error ? <Notice tone="error" text={error} /> : null}
        {started ? <Notice tone="info" text={t("edit.started")} /> : null}
        <ErrorNotice error={setActive.error ?? remove.error ?? run.error} appKey="flow" />
        <Button
          variant="secondary"
          label={t("edit.test")}
          loading={run.isPending}
          onPress={() => {
            let data: Record<string, unknown> | null = null;
            if (payload.trim()) {
              try {
                data = JSON.parse(payload) as Record<string, unknown>;
              } catch {
                setError(t("edit.invalidJson"));
                return;
              }
            }
            setError(null);
            run.mutate({ id, payload: data }, { onSuccess: () => setStarted(true) });
          }}
        />
      </Card>
      <Section title={t("edit.history")}>
        {runs.data && !runs.data.length ? (
          <Text style={[textStyles.body, { color: c.textSecondary }]}>{t("edit.noRuns")}</Text>
        ) : null}
        {(runs.data ?? []).length ? (
          <ListCard>
            {(runs.data ?? []).slice(0, 20).map((r) => (
              <ListRow
                key={r.id}
                title={`${formatDate(r.started_at.slice(0, 10), language, false)} ${formatTime(r.started_at, language)}`}
                meta={[
                  t("runs.step", { step: Math.min(r.step + 1, r.steps), steps: r.steps }),
                  r.error,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                right={<Badge label={t(`runStatus.${r.status}`)} tone={RUN_TONE[r.status]} />}
                onPress={() => router.navigate(`/r/${r.id}` as never)}
              />
            ))}
          </ListCard>
        ) : null}
      </Section>
    </View>
  );
}

/** Créer (éventuellement depuis un modèle) ou modifier un flux. */
export default function WorkflowPage() {
  const { t } = useTranslation();
  const { id, tpl } = useLocalSearchParams<{ id: string; tpl?: string }>();
  const isNew = id === "new";
  const list = useWorkflows(!isNew);
  if (!isNew && list.isLoading) return <Loading />;
  const existing = list.data?.find((w) => w.id === id);
  const template = TEMPLATES.find((x) => x.id === tpl);
  const initial = existing
    ? { ...existing }
    : {
        name: template ? t(`tpl.${template.id}`) : "",
        description: "",
        ...(template?.workflow ?? { trigger: "manual", conditions: [], actions: [] }),
      };
  if (!isNew && !existing)
    return (
      <Page>
        <ErrorNotice error={list.error ?? new Error("not_found")} appKey="flow" />
      </Page>
    );
  return (
    <Page narrow>
      <PageHeader
        title={existing?.name ?? t("list.new")}
        subtitle={existing ? t(`trigger.${existing.trigger}`) : undefined}
        actions={
          <Button
            variant="ghost"
            label={`← ${t("nav.workflows")}`}
            onPress={() => router.navigate("/" as never)}
          />
        }
      />
      <WorkflowEditor
        key={existing?.id ?? `new-${tpl ?? ""}`}
        id={existing?.id ?? null}
        initial={initial}
        onSaved={(newId) => {
          if (isNew) router.replace(`/w/${newId}` as never);
        }}
      />
      {existing ? <Controls id={existing.id} active={existing.active} /> : null}
    </Page>
  );
}
