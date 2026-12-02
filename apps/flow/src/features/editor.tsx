/** Éditeur visuel d'un flux : déclencheur, conditions, étapes ordonnées. */
import {
  ACTION_TYPES,
  type Action,
  type Condition,
  EVENTS,
  OPS,
  TRIGGERS,
  validateWorkflow,
  type Workflow,
} from "@ra/flow-core";
import { ErrorNotice, SelectField, useMembers } from "@ra/kit";
import { Button, Card, Field, Notice, radius, space, Text, textStyles, useTheme } from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useProjects, useSaveWorkflow } from "./api";

type Draft = Workflow & { name: string; description: string };
let nextKey = 1;

function blank(type: Action["type"]): Action {
  switch (type) {
    case "notify":
      return { type, to: "role:manager", title: "" };
    case "wait":
      return { type, minutes: 60 };
    case "approval":
      return { type, role: "manager", title: "" };
    case "create_task":
      return { type, project_id: "", title: "" };
    case "create_ticket":
      return { type, subject: "", body: "", priority: "normal" };
    default:
      return { type: "log", message: "" };
  }
}

function StepEditor({ action, onChange }: { action: Action; onChange: (a: Action) => void }) {
  const { t } = useTranslation();
  const members = useMembers();
  const projects = useProjects(action.type === "create_task");
  const titleLabel = t("edit.title", { champ: "{{champ}}", field: "{{field}}" });
  switch (action.type) {
    case "notify":
      return (
        <>
          <SelectField
            label={t("edit.to")}
            value={action.to}
            onChange={(v) => onChange({ ...action, to: v })}
            options={[
              ...(["member", "manager", "admin"] as const).map((r) => ({
                value: `role:${r}`,
                label: t(`edit.toRole.${r}`),
              })),
              { value: "actor", label: t("edit.toActor") },
              ...(members.data ?? []).map((m) => ({ value: `user:${m.user_id}`, label: m.label })),
            ]}
          />
          <Field
            label={titleLabel}
            value={action.title}
            onChangeText={(v) => onChange({ ...action, title: v })}
            maxLength={200}
          />
          <Field
            label={t("edit.body")}
            value={action.body ?? ""}
            onChangeText={(v) => onChange({ ...action, body: v })}
            maxLength={1000}
          />
        </>
      );
    case "wait":
      return (
        <Field
          label={t("edit.minutes")}
          value={String(action.minutes)}
          onChangeText={(v) => onChange({ ...action, minutes: Number(v.replace(/\D/g, "")) || 0 })}
          keyboardType="number-pad"
        />
      );
    case "approval":
      return (
        <>
          <SelectField
            label={t("edit.role")}
            value={action.role}
            onChange={(v) => onChange({ ...action, role: v })}
            options={(["manager", "admin"] as const).map((r) => ({
              value: r,
              label: t(`edit.toRole.${r}`),
            }))}
          />
          <Field
            label={titleLabel}
            value={action.title}
            onChangeText={(v) => onChange({ ...action, title: v })}
            maxLength={200}
          />
        </>
      );
    case "create_task":
      return (
        <>
          <SelectField
            label={t("edit.project")}
            value={action.project_id || null}
            onChange={(v) => onChange({ ...action, project_id: v })}
            options={(projects.data ?? []).map((p) => ({
              value: p.id,
              label: `${p.code} · ${p.name}`,
            }))}
          />
          <Field
            label={t("edit.taskTitle")}
            value={action.title}
            onChangeText={(v) => onChange({ ...action, title: v })}
            maxLength={300}
          />
          <Field
            label={t("edit.dueInDays")}
            value={action.due_in_days === undefined ? "" : String(action.due_in_days)}
            onChangeText={(v) => {
              const n = v.replace(/\D/g, "");
              const { due_in_days: _drop, ...rest } = action;
              onChange(n ? { ...rest, due_in_days: Number(n) } : rest);
            }}
            keyboardType="number-pad"
          />
        </>
      );
    case "create_ticket":
      return (
        <>
          <Field
            label={t("edit.subject")}
            value={action.subject}
            onChangeText={(v) => onChange({ ...action, subject: v })}
            maxLength={300}
          />
          <Field
            label={t("edit.body")}
            value={action.body}
            onChangeText={(v) => onChange({ ...action, body: v })}
            multiline
            maxLength={5000}
          />
          <SelectField
            label={t("edit.priority")}
            value={action.priority ?? "normal"}
            onChange={(v) => onChange({ ...action, priority: v })}
            options={(["low", "normal", "high", "urgent"] as const).map((p) => ({
              value: p,
              label: p,
            }))}
          />
        </>
      );
    default:
      return (
        <Field
          label={t("edit.message")}
          value={action.message}
          onChangeText={(v) => onChange({ ...action, message: v })}
          maxLength={500}
        />
      );
  }
}

export function WorkflowEditor({
  id,
  initial,
  onSaved,
}: {
  id: string | null;
  initial: Draft;
  onSaved: (id: string) => void;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const save = useSaveWorkflow();
  const [d, setD] = useState<Draft>(initial);
  const [problems, setProblems] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  // Clés stables des lignes (les conditions et étapes n'ont pas d'identifiant).
  const [ck, setCk] = useState<number[]>(() => initial.conditions.map(() => nextKey++));
  const [ak, setAk] = useState<number[]>(() => initial.actions.map(() => nextKey++));
  const fields = EVENTS.find((e) => e.kind === d.trigger)?.fields ?? [];
  const setCond = (i: number, p: Partial<Condition>) =>
    setD({ ...d, conditions: d.conditions.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  const setAction = (i: number, a: Action) =>
    setD({ ...d, actions: d.actions.map((x, k) => (k === i ? a : x)) });
  const move = (i: number, by: number) => {
    const next = [...d.actions];
    const [a] = next.splice(i, 1);
    if (a) next.splice(i + by, 0, a);
    setD({ ...d, actions: next });
    const keys = [...ak];
    const [k] = keys.splice(i, 1);
    if (k !== undefined) keys.splice(i + by, 0, k);
    setAk(keys);
  };

  const submit = () => {
    const errs = validateWorkflow(d);
    if (!d.name.trim()) errs.push("invalid_workflow");
    setProblems(errs);
    setSaved(false);
    if (errs.length) return;
    save.mutate(
      {
        id,
        data: {
          name: d.name,
          description: d.description,
          trigger: d.trigger,
          conditions: d.conditions,
          actions: d.actions,
        },
      },
      {
        onSuccess: (newId) => {
          setSaved(true);
          onSaved(newId);
        },
      },
    );
  };

  return (
    <View style={{ gap: space.md }}>
      <Card>
        <Field
          label={t("edit.name")}
          value={d.name}
          onChangeText={(v) => setD({ ...d, name: v })}
          maxLength={200}
        />
        <Field
          label={t("edit.description")}
          value={d.description}
          onChangeText={(v) => setD({ ...d, description: v })}
          maxLength={2000}
        />
        <SelectField
          label={t("edit.trigger")}
          value={d.trigger}
          onChange={(v) => setD({ ...d, trigger: v })}
          options={TRIGGERS.map((x) => ({ value: x, label: t(`trigger.${x}`) }))}
        />
      </Card>

      <Card>
        <Text style={[textStyles.kicker, { color: c.textSecondary }]}>{t("edit.conditions")}</Text>
        {fields.length ? (
          <Text style={[textStyles.meta, { color: c.textFaint }]}>
            {t("edit.fieldsHint", { fields: fields.join(", ") })}
          </Text>
        ) : null}
        {d.conditions.map((x, i) => (
          <View
            key={ck[i]}
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: space.xs,
              alignItems: "flex-end",
            }}
          >
            <View style={{ flexGrow: 1, flexBasis: 140 }}>
              <Field
                label={t("edit.field")}
                value={x.field}
                onChangeText={(v) => setCond(i, { field: v.toLowerCase() })}
                maxLength={40}
              />
            </View>
            <View style={{ flexGrow: 1, flexBasis: 160 }}>
              <SelectField
                label=" "
                value={x.op}
                onChange={(v) => setCond(i, { op: v })}
                options={OPS.map((o) => ({ value: o, label: t(`op.${o}`) }))}
              />
            </View>
            <View style={{ flexGrow: 1, flexBasis: 140 }}>
              <Field
                label={t("edit.value")}
                value={x.value}
                onChangeText={(v) => setCond(i, { value: v })}
                maxLength={200}
              />
            </View>
            <Button
              variant="ghost"
              label={t("edit.remove")}
              onPress={() => {
                setD({ ...d, conditions: d.conditions.filter((_, k) => k !== i) });
                setCk(ck.filter((_, k) => k !== i));
              }}
            />
          </View>
        ))}
        <Button
          variant="ghost"
          label={t("edit.addCondition")}
          onPress={() => {
            setD({
              ...d,
              conditions: [...d.conditions, { field: fields[0] ?? "", op: "eq", value: "" }],
            });
            setCk([...ck, nextKey++]);
          }}
        />
      </Card>

      <Text style={[textStyles.kicker, { color: c.textSecondary }]}>{t("edit.steps")}</Text>
      {d.actions.map((a, i) => (
        <View
          key={ak[i]}
          style={{
            borderLeftWidth: 3,
            borderLeftColor: c.accentEdge,
            borderRadius: radius.sm,
            paddingLeft: space.sm,
          }}
        >
          <Card>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: space.xs,
                flexWrap: "wrap",
              }}
            >
              <Text style={[textStyles.label, { color: c.text, flex: 1 }]}>
                {i + 1}. {t(`action.${a.type}`)}
              </Text>
              {i > 0 ? (
                <Button variant="ghost" label={t("edit.up")} onPress={() => move(i, -1)} />
              ) : null}
              {i < d.actions.length - 1 ? (
                <Button variant="ghost" label={t("edit.down")} onPress={() => move(i, 1)} />
              ) : null}
              <Button
                variant="ghost"
                label={t("edit.remove")}
                onPress={() => {
                  setD({ ...d, actions: d.actions.filter((_, k) => k !== i) });
                  setAk(ak.filter((_, k) => k !== i));
                }}
              />
            </View>
            <StepEditor action={a} onChange={(x) => setAction(i, x)} />
          </Card>
        </View>
      ))}
      {d.actions.length < 20 ? (
        <SelectField
          label={t("edit.addStep")}
          value={null}
          onChange={(v) => {
            setD({ ...d, actions: [...d.actions, blank(v)] });
            setAk([...ak, nextKey++]);
          }}
          options={ACTION_TYPES.map((x) => ({ value: x, label: t(`action.${x}`) }))}
        />
      ) : null}
      {problems.length ? <Notice tone="error" text={t("errors.invalid_workflow")} /> : null}
      {saved ? <Notice tone="info" text={t("edit.saved")} /> : null}
      <ErrorNotice error={save.error} appKey="flow" />
      <Button label={t("edit.save")} loading={save.isPending} onPress={submit} />
    </View>
  );
}
