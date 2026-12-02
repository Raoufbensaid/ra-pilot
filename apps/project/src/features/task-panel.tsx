import {
  DateField,
  ErrorNotice,
  formatDate,
  formatMinutes,
  formatTime,
  parseHours,
  SelectField,
  todayIso,
  useMembers,
} from "@ra/kit";
import { createsCycle, PRIORITIES, type Priority } from "@ra/project-core";
import { Button, Card, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { language } from "@/i18n";
import {
  type Project,
  type Task,
  useAddComment,
  useAddDependency,
  useComments,
  useDeleteTask,
  useLogTime,
  useRemoveDependency,
  useSaveTask,
} from "./api";

const NONE = "__none__";

/** Création ou modification d'une tâche (responsable du projet ou manager). */
export function TaskEditor({
  project,
  task,
  onDone,
}: {
  project: Project;
  task?: Task;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const members = useMembers();
  const save = useSaveTask();
  const remove = useDeleteTask();
  const [f, setF] = useState({
    title: task?.title ?? "",
    description: task?.description ?? "",
    assignee: task?.assignee ?? NONE,
    priority: (task?.priority ?? "normal") as Priority,
    start_date: task?.start_date ?? "",
    due_date: task?.due_date ?? "",
    estimate: task?.estimate_min ? String(task.estimate_min / 60).replace(".", ",") : "",
    milestone: task?.milestone ?? false,
    parent_id: task?.parent_id ?? NONE,
  });
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const half = { flexGrow: 1, flexBasis: 180 } as const;
  const parents = project.tasks.filter((x) => x.parent_id === null && x.id !== task?.id);

  const submit = () => {
    const hours = Number(f.estimate.trim().replace(",", "."));
    const estimate =
      f.estimate.trim() && hours >= 0 && hours <= 1600 ? Math.round(hours * 60) : null;
    if (!f.title.trim() || (f.estimate.trim() && estimate === null))
      return setError(t("errors.invalid_task"));
    setError(null);
    save.mutate(
      {
        project: project.id,
        id: task?.id ?? null,
        data: {
          title: f.title,
          description: f.description,
          assignee: f.assignee === NONE ? "" : f.assignee,
          priority: f.priority,
          start_date: f.start_date,
          due_date: f.due_date,
          estimate_min: estimate === null ? "" : String(estimate),
          milestone: f.milestone,
          parent_id: f.parent_id === NONE ? "" : f.parent_id,
        },
      },
      { onSuccess: onDone },
    );
  };

  return (
    <Card>
      <Field
        label={t("task.title")}
        value={f.title}
        onChangeText={(v) => set({ title: v })}
        maxLength={300}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <View style={half}>
          <SelectField
            label={t("task.assignee")}
            value={f.assignee}
            onChange={(v) => set({ assignee: v })}
            options={[
              { value: NONE, label: t("task.nobody") },
              ...(members.data ?? []).map((m) => ({ value: m.user_id, label: m.label })),
            ]}
          />
        </View>
        <View style={half}>
          <SelectField
            label={t("task.priority")}
            value={f.priority}
            onChange={(v) => set({ priority: v })}
            options={PRIORITIES.map((p) => ({ value: p, label: t(`priority.${p}`) }))}
          />
        </View>
        <View style={half}>
          <DateField
            label={t("task.start")}
            value={f.start_date}
            onChange={(v) => set({ start_date: v })}
          />
        </View>
        <View style={half}>
          <DateField
            label={t("task.due")}
            value={f.due_date}
            onChange={(v) => set({ due_date: v })}
          />
        </View>
        <View style={half}>
          <Field
            label={t("task.estimate")}
            value={f.estimate}
            onChangeText={(v) => set({ estimate: v })}
            keyboardType="decimal-pad"
          />
        </View>
        <View style={half}>
          <SelectField
            label={t("task.parent")}
            value={f.parent_id}
            onChange={(v) => set({ parent_id: v })}
            options={[
              { value: NONE, label: t("task.noParent") },
              ...parents.map((p) => ({ value: p.id, label: p.title })),
            ]}
          />
        </View>
      </View>
      <Field
        label={t("task.description")}
        value={f.description}
        onChangeText={(v) => set({ description: v })}
        multiline
        maxLength={5000}
      />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: f.milestone }}
        onPress={() => set({ milestone: !f.milestone })}
        style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}
      >
        <Text style={textStyles.body}>{f.milestone ? "☑" : "☐"}</Text>
        <Text style={textStyles.body}>{t("task.milestone")}</Text>
      </Pressable>
      {error ? <Notice tone="error" text={error} /> : null}
      <ErrorNotice error={save.error ?? remove.error} appKey="project" />
      <Button label={t("task.save")} onPress={submit} loading={save.isPending} />
      {task ? (
        <Button
          variant="ghost"
          label={t("task.delete")}
          onPress={() => remove.mutate(task.id, { onSuccess: onDone })}
        />
      ) : null}
    </Card>
  );
}

/** Détail d'une tâche : prérequis, commentaires, temps passé. */
export function TaskDetail({
  project,
  task,
  canLog,
}: {
  project: Project;
  task: Task;
  canLog: boolean;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const comments = useComments(task.id);
  const addComment = useAddComment();
  const addDep = useAddDependency();
  const removeDep = useRemoveDependency();
  const log = useLogTime();
  const [body, setBody] = useState("");
  const [day, setDay] = useState(todayIso());
  const [hours, setHours] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const deps = project.dependencies.filter((d) => d.task_id === task.id);
  const title = (id: string) => project.tasks.find((x) => x.id === id)?.title ?? "";
  const candidates = project.tasks.filter(
    (x) =>
      x.id !== task.id &&
      !deps.some((d) => d.depends_on === x.id) &&
      !createsCycle(project.dependencies, task.id, x.id),
  );

  return (
    <Card>
      <Text style={[textStyles.kicker, { color: c.textSecondary }]}>{t("task.deps")}</Text>
      {deps.map((d) => (
        <View
          key={d.depends_on}
          style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
        >
          <Text style={[textStyles.body, { color: c.text, flex: 1 }]}>{title(d.depends_on)}</Text>
          {project.can_manage ? (
            <Button
              variant="ghost"
              label={t("task.removeDep")}
              onPress={() => removeDep.mutate({ task: task.id, dependsOn: d.depends_on })}
            />
          ) : null}
        </View>
      ))}
      {project.can_manage && candidates.length ? (
        <SelectField
          label={t("task.addDep")}
          value={null}
          onChange={(v) => addDep.mutate({ task: task.id, dependsOn: v })}
          options={candidates.map((x) => ({ value: x.id, label: x.title }))}
        />
      ) : null}
      <ErrorNotice error={addDep.error ?? removeDep.error} appKey="project" />

      <Text style={[textStyles.kicker, { color: c.textSecondary }]}>{t("task.comments")}</Text>
      {(comments.data ?? []).map((m) => (
        <View key={m.id} style={{ gap: 2 }}>
          <Text style={[textStyles.meta, { color: c.textSecondary }]}>
            {m.by} · {formatDate(m.at.slice(0, 10), language)} {formatTime(m.at, language)}
          </Text>
          <Text style={[textStyles.body, { color: c.text }]}>{m.body}</Text>
        </View>
      ))}
      <Field
        label={t("task.comment")}
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={5000}
      />
      <ErrorNotice error={addComment.error} appKey="project" />
      <Button
        variant="secondary"
        label={t("task.send")}
        disabled={!body.trim()}
        loading={addComment.isPending}
        onPress={() => addComment.mutate({ task: task.id, body }, { onSuccess: () => setBody("") })}
      />

      <Text style={[textStyles.kicker, { color: c.textSecondary }]}>
        {t("task.time")} · {t("task.logged", { time: formatMinutes(task.logged_min, language) })}
      </Text>
      {canLog ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            <View style={{ flexGrow: 1, flexBasis: 160 }}>
              <DateField label={t("task.logDay")} value={day} onChange={setDay} />
            </View>
            <View style={{ flexGrow: 1, flexBasis: 160 }}>
              <Field
                label={t("task.logHours")}
                value={hours}
                onChangeText={setHours}
                keyboardType="decimal-pad"
              />
            </View>
          </View>
          <Field label={t("task.logNote")} value={note} onChangeText={setNote} maxLength={500} />
          {error ? <Notice tone="error" text={error} /> : null}
          <ErrorNotice error={log.error} appKey="project" />
          <Button
            variant="secondary"
            label={t("task.log")}
            loading={log.isPending}
            onPress={() => {
              const minutes = parseHours(hours);
              if (!minutes) return setError(t("errors.invalid_time"));
              setError(null);
              log.mutate(
                { task: task.id, day, minutes, note },
                {
                  onSuccess: () => {
                    setHours("");
                    setNote("");
                  },
                },
              );
            }}
          />
        </>
      ) : null}
    </Card>
  );
}
