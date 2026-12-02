import { useSession } from "@ra/auth";
import {
  Badge,
  Chips,
  DateField,
  ErrorNotice,
  formatCents,
  formatDate,
  formatMinutes,
  Kpi,
  KpiRow,
  Loading,
  monthBounds,
  Page,
  PageHeader,
  parseEuros,
  Section,
  todayIso,
  useWide,
} from "@ra/kit";
import {
  ganttBars,
  isLate,
  monthGrid,
  progress,
  STATUSES,
  type TaskStatus,
} from "@ra/project-core";
import { Button, Card, Field, Notice, radius, space, Text, textStyles, useTheme } from "@ra/ui";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { type Project, type Task, useAddCost, useMoveTask, useProject } from "@/features/api";
import { ProjectForm } from "@/features/project-form";
import { TaskDetail, TaskEditor } from "@/features/task-panel";
import { PROJECT_TONE } from "@/features/tones";
import { language } from "@/i18n";

type View_ = "board" | "list" | "calendar" | "gantt";
const PRIO_TONE = { low: "neutral", normal: "neutral", high: "warning", urgent: "danger" } as const;

function TaskCard({
  task,
  onOpen,
  selected,
}: {
  task: Task;
  onOpen: () => void;
  selected: boolean;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const late = isLate(task, todayIso());
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      style={{
        backgroundColor: c.surface,
        borderRadius: radius.md,
        padding: space.sm,
        gap: 4,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? c.accentEdge : c.border,
      }}
    >
      <Text style={[textStyles.label, { color: c.text }]} numberOfLines={3}>
        {task.milestone ? "◆ " : ""}
        {task.title}
      </Text>
      <Text style={[textStyles.meta, { color: late ? c.danger : c.textSecondary }]}>
        {[
          task.assignee_label,
          task.due_date ? formatDate(task.due_date, language, false) : "",
          late ? t("task.late") : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </Text>
      {task.priority !== "normal" ? (
        <Badge label={t(`priority.${task.priority}`)} tone={PRIO_TONE[task.priority]} />
      ) : null}
    </Pressable>
  );
}

function Board({
  project,
  open,
  selected,
  me,
}: {
  project: Project;
  open: (id: string) => void;
  selected: string | null;
  me: string | null;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const move = useMoveTask();
  return (
    <>
      <ErrorNotice error={move.error} appKey="project" />
      <ScrollView horizontal contentContainerStyle={{ gap: space.sm }}>
        {STATUSES.map((s, i) => {
          const tasks = project.tasks.filter((x) => x.status === s);
          return (
            <View
              key={s}
              style={{
                width: 260,
                gap: space.xs,
                backgroundColor: c.background,
                padding: space.xs,
                borderRadius: radius.md,
              }}
            >
              <Text style={[textStyles.kicker, { color: c.textSecondary }]}>
                {t(`status.${s}`)} · {tasks.length}
              </Text>
              {tasks.map((x) => {
                const canMove = project.can_manage || x.assignee === me;
                return (
                  <View key={x.id} style={{ gap: 4 }}>
                    <TaskCard task={x} onOpen={() => open(x.id)} selected={selected === x.id} />
                    {canMove ? (
                      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                        {i > 0 ? (
                          <Button
                            variant="ghost"
                            label={`← ${t(`status.${STATUSES[i - 1]}`)}`}
                            onPress={() =>
                              move.mutate({ id: x.id, status: STATUSES[i - 1] as TaskStatus })
                            }
                          />
                        ) : (
                          <View />
                        )}
                        {i < STATUSES.length - 1 ? (
                          <Button
                            variant="ghost"
                            label={`${t(`status.${STATUSES[i + 1]}`)} →`}
                            onPress={() =>
                              move.mutate({ id: x.id, status: STATUSES[i + 1] as TaskStatus })
                            }
                          />
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          );
        })}
      </ScrollView>
    </>
  );
}

function ListView({
  project,
  open,
  selected,
}: {
  project: Project;
  open: (id: string) => void;
  selected: string | null;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const main = project.tasks.filter((x) => x.parent_id === null);
  const row = (x: Task, sub: boolean) => (
    <Pressable
      key={x.id}
      onPress={() => open(x.id)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space.sm,
        paddingVertical: space.xs,
        paddingLeft: sub ? space.lg : 0,
        borderBottomWidth: 1,
        borderBottomColor: c.border,
        backgroundColor: selected === x.id ? c.background : "transparent",
      }}
    >
      <Text style={[textStyles.body, { color: c.text, flex: 1 }]}>
        {x.milestone ? "◆ " : ""}
        {x.title}
      </Text>
      <Text style={[textStyles.meta, { color: c.textSecondary }]}>{x.assignee_label}</Text>
      <Text
        style={[textStyles.meta, { color: isLate(x, todayIso()) ? c.danger : c.textSecondary }]}
      >
        {x.due_date ? formatDate(x.due_date, language, false) : ""}
      </Text>
      <Badge
        label={t(`status.${x.status}`)}
        tone={x.status === "done" ? "ok" : x.status === "todo" ? "neutral" : "accent"}
      />
    </Pressable>
  );
  return (
    <Card>
      {main.map((m) => (
        <View key={m.id}>
          {row(m, false)}
          {project.tasks.filter((s) => s.parent_id === m.id).map((s) => row(s, true))}
        </View>
      ))}
    </Card>
  );
}

function Calendar({
  project,
  anchor,
  open,
}: {
  project: Project;
  anchor: string;
  open: (id: string) => void;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const month = anchor.slice(0, 7);
  return (
    <Card>
      <View style={{ flexDirection: "row" }}>
        {(monthGrid(anchor)[0] ?? []).map((day, i) => (
          <Text
            key={day}
            style={[textStyles.meta, { flex: 1, textAlign: "center", color: c.textSecondary }]}
          >
            {t("project.weekdays").split(",")[i]}
          </Text>
        ))}
      </View>
      {monthGrid(anchor).map((week) => (
        <View key={week[0]} style={{ flexDirection: "row" }}>
          {week.map((day) => (
            <View
              key={day}
              style={{
                flex: 1,
                minHeight: 72,
                borderWidth: 0.5,
                borderColor: c.border,
                padding: 2,
                opacity: day.startsWith(month) ? 1 : 0.45,
              }}
            >
              <Text
                style={[
                  textStyles.meta,
                  { color: day === todayIso() ? c.accentEdge : c.textSecondary },
                ]}
              >
                {Number(day.slice(8))}
              </Text>
              {project.tasks
                .filter((x) => x.due_date === day)
                .map((x) => (
                  <Pressable key={x.id} onPress={() => open(x.id)}>
                    <Text
                      numberOfLines={1}
                      style={[
                        textStyles.meta,
                        { color: x.status === "done" ? c.textFaint : c.text },
                      ]}
                    >
                      {x.milestone ? "◆ " : "• "}
                      {x.title}
                    </Text>
                  </Pressable>
                ))}
            </View>
          ))}
        </View>
      ))}
    </Card>
  );
}

function Gantt({
  project,
  anchor,
  open,
}: {
  project: Project;
  anchor: string;
  open: (id: string) => void;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const { from, to } = monthBounds(anchor);
  const bars = ganttBars(project.tasks, from, to);
  const today = todayIso();
  const todayLeft =
    today >= from && today <= to
      ? ((Number(today.slice(8)) - 1) / Number(to.slice(8))) * 100
      : null;
  if (!bars.length) return <Notice tone="info" text={t("project.noDates")} />;
  return (
    <Card>
      {bars.map((b) => (
        <Pressable
          key={b.id}
          onPress={() => open(b.id)}
          style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}
        >
          <Text numberOfLines={1} style={[textStyles.meta, { width: 140, color: c.text }]}>
            {b.title}
          </Text>
          <View style={{ flex: 1, height: 18, backgroundColor: c.background, borderRadius: 4 }}>
            {todayLeft !== null ? (
              <View
                style={{
                  position: "absolute",
                  left: `${todayLeft}%`,
                  top: 0,
                  bottom: 0,
                  width: 2,
                  backgroundColor: c.danger,
                }}
              />
            ) : null}
            <View
              style={{
                position: "absolute",
                left: `${b.left}%`,
                width: `${b.width}%`,
                top: 3,
                bottom: 3,
                borderRadius: 4,
                backgroundColor: b.status === "done" ? c.textFaint : c.accentEdge,
              }}
            />
          </View>
        </Pressable>
      ))}
    </Card>
  );
}

function Costs({ project }: { project: Project }) {
  const { t } = useTranslation();
  const c = useTheme();
  const add = useAddCost();
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(todayIso());
  return (
    <Section title={t("project.costs")}>
      <Card>
        {project.costs.map((x) => (
          <View key={x.id} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={[textStyles.body, { color: c.text }]}>
              {formatDate(x.day, language)} · {x.label}
            </Text>
            <Text style={[textStyles.body, { color: c.text }]}>
              {formatCents(x.amount_cents, language)}
            </Text>
          </View>
        ))}
        {project.can_manage ? (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              <View style={{ flexGrow: 2, flexBasis: 200 }}>
                <Field
                  label={t("project.costLabel")}
                  value={label}
                  onChangeText={setLabel}
                  maxLength={200}
                />
              </View>
              <View style={{ flexGrow: 1, flexBasis: 120 }}>
                <Field
                  label={t("project.costAmount")}
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={{ flexGrow: 1, flexBasis: 160 }}>
                <DateField label={t("task.logDay")} value={day} onChange={setDay} />
              </View>
            </View>
            <ErrorNotice error={add.error} appKey="project" />
            <Button
              variant="secondary"
              label={t("project.addCost")}
              disabled={!label.trim() || parseEuros(amount) === null}
              loading={add.isPending}
              onPress={() =>
                add.mutate(
                  { project: project.id, label, amount: parseEuros(amount) ?? 0, day },
                  {
                    onSuccess: () => {
                      setLabel("");
                      setAmount("");
                    },
                  },
                )
              }
            />
          </>
        ) : null}
      </Card>
    </Section>
  );
}

/** Un projet : Kanban, liste, calendrier, Gantt, tâche ouverte, budget. */
export default function ProjectPage() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useProject(String(id));
  const me = useSession().session?.user.id ?? null;
  const wide = useWide();
  const c = useTheme();
  const [view, setView] = useState<View_>("board");
  const [anchor, setAnchor] = useState(todayIso());
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<"project" | "new" | "task" | null>(null);

  if (q.isLoading) return <Loading />;
  if (!q.data)
    return (
      <Page>
        <ErrorNotice error={q.error} appKey="project" />
      </Page>
    );
  const p = q.data;
  const spent =
    Math.round((p.logged_min * p.hourly_rate_cents) / 60) +
    p.costs.reduce((a, x) => a + x.amount_cents, 0);
  const task = p.tasks.find((x) => x.id === selected) ?? null;
  const open = (tid: string) => {
    setSelected(tid);
    setEditing(null);
  };
  const shift = (n: number) => {
    const d = new Date(`${anchor.slice(0, 7)}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + n);
    setAnchor(d.toISOString().slice(0, 10));
  };

  const side = (
    <View style={{ gap: space.sm }}>
      {editing === "new" ? <TaskEditor project={p} onDone={() => setEditing(null)} /> : null}
      {task && editing !== "new" ? (
        <>
          <Card>
            <Text style={[textStyles.title, { color: c.text }]}>{task.title}</Text>
            {task.description ? (
              <Text style={[textStyles.body, { color: c.text }]}>{task.description}</Text>
            ) : null}
            <Text style={[textStyles.meta, { color: c.textSecondary }]}>
              {[
                t(`status.${task.status}`),
                t(`priority.${task.priority}`),
                task.assignee_label,
                task.start_date
                  ? `${t("task.start")} ${formatDate(task.start_date, language)}`
                  : "",
                task.due_date ? `${t("task.due")} ${formatDate(task.due_date, language)}` : "",
                task.estimate_min
                  ? `${t("task.estimate")} ${formatMinutes(task.estimate_min, language)}`
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
            {p.can_manage ? (
              <Button
                variant="secondary"
                label={t("project.edit")}
                onPress={() => setEditing(editing === "task" ? null : "task")}
              />
            ) : null}
          </Card>
          {editing === "task" ? (
            <TaskEditor
              key={task.id}
              project={p}
              task={task}
              onDone={() => {
                setEditing(null);
                if (!p.tasks.some((x) => x.id === task.id)) setSelected(null);
              }}
            />
          ) : null}
          <TaskDetail
            key={task.id}
            project={p}
            task={task}
            canLog={p.can_manage || task.assignee === me}
          />
        </>
      ) : null}
    </View>
  );

  return (
    <Page>
      <PageHeader
        title={`${p.code} · ${p.name}`}
        subtitle={[
          p.client_name,
          p.owner_label,
          p.due_date ? `${t("projects.due")} ${formatDate(p.due_date, language)}` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          p.can_manage ? (
            <View style={{ flexDirection: "row", gap: space.xs }}>
              <Button
                variant="secondary"
                label={t("project.edit")}
                onPress={() => setEditing(editing === "project" ? null : "project")}
              />
              <Button
                label={t("project.addTask")}
                onPress={() => {
                  setSelected(null);
                  setEditing(editing === "new" ? null : "new");
                }}
              />
            </View>
          ) : null
        }
      />
      <Badge label={t(`projectStatus.${p.status}`)} tone={PROJECT_TONE[p.status]} />
      {editing === "project" ? <ProjectForm project={p} onDone={() => setEditing(null)} /> : null}
      <KpiRow>
        <Kpi label={t("project.progress")} value={`${progress(p.tasks)} %`} tone="accent" />
        <Kpi label={t("project.time")} value={formatMinutes(p.logged_min, language)} />
        <Kpi label={t("project.budget")} value={formatCents(p.budget_cents, language)} />
        <Kpi
          label={t("project.spent")}
          value={formatCents(spent, language)}
          hint={
            p.budget_cents && spent > p.budget_cents
              ? t("project.overBudget")
              : `${t("project.remaining")} ${formatCents(p.budget_cents - spent, language)}`
          }
          tone={p.budget_cents && spent > p.budget_cents ? "danger" : "neutral"}
        />
      </KpiRow>
      <Chips
        value={view}
        onChange={setView}
        options={(["board", "list", "calendar", "gantt"] as const).map((v) => ({
          value: v,
          label: t(`project.views.${v}`),
        }))}
      />
      {view === "calendar" || view === "gantt" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Button variant="ghost" label={`← ${t("project.prev")}`} onPress={() => shift(-1)} />
          <Text style={[textStyles.label, { color: c.text }]}>
            {new Date(`${anchor.slice(0, 7)}-01T12:00:00Z`).toLocaleDateString(language, {
              month: "long",
              year: "numeric",
            })}
          </Text>
          <Button variant="ghost" label={`${t("project.next")} →`} onPress={() => shift(1)} />
        </View>
      ) : null}
      <View
        style={{ flexDirection: wide ? "row" : "column", gap: space.md, alignItems: "flex-start" }}
      >
        <View
          style={{ flex: wide ? 2 : undefined, width: wide ? undefined : "100%", gap: space.sm }}
        >
          {view === "board" ? <Board project={p} open={open} selected={selected} me={me} /> : null}
          {view === "list" ? <ListView project={p} open={open} selected={selected} /> : null}
          {view === "calendar" ? <Calendar project={p} anchor={anchor} open={open} /> : null}
          {view === "gantt" ? <Gantt project={p} anchor={anchor} open={open} /> : null}
        </View>
        {task || editing === "new" ? (
          <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : "100%" }}>
            {side}
          </View>
        ) : null}
      </View>
      <Costs project={p} />
      <Section title={t("project.docs")}>
        <Card>
          <Text style={[textStyles.body, { color: c.text }]}>
            {t("project.docsCount", { count: p.docs })}
          </Text>
          {Platform.OS === "web" ? (
            <Button
              variant="secondary"
              label={t("project.openDocs")}
              onPress={() => window.location.assign("/docs")}
            />
          ) : null}
        </Card>
      </Section>
    </Page>
  );
}
