/** Aujourd'hui : chiffres du pipeline, puis les tâches en retard, du jour et à venir. */
import { pipeline, type TaskBucket, taskBucket, wonThisMonth } from "@ra/crm-core";
import { Button, Card, Notice, Text, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";
import { useContacts, useDeals, useTasks } from "@/features/api";
import { TaskRow } from "@/features/task-row";
import { Heading, listStyles, Screen, Section, Tile } from "@/features/ui";
import { language } from "@/i18n";
import { formatCents, todayIso } from "@/lib/format";
import { openPilot } from "@/lib/open-pilot";
import { supabase } from "@/lib/supabase";

const BUCKETS: { bucket: TaskBucket; label: string }[] = [
  { bucket: "overdue", label: "today.overdue" },
  { bucket: "today", label: "today.dueToday" },
  { bucket: "upcoming", label: "today.upcoming" },
  { bucket: "done", label: "today.done" },
];

export default function TodayScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const l = listStyles(c);
  const tasks = useTasks();
  const deals = useDeals();
  const contacts = useContacts();
  const today = todayIso();
  const names = new Map((contacts.data ?? []).map((ct) => [ct.id, ct.name]));
  const p = pipeline(deals.data ?? []);
  const won = wonThisMonth(deals.data ?? [], today);
  const all = tasks.data ?? [];
  const grouped = BUCKETS.map((b) => ({
    ...b,
    tasks: all.filter(
      (k) => taskBucket({ dueOn: k.dueOn, done: k.doneAt !== null }, today) === b.bucket,
    ),
  })).filter((g) => g.tasks.length > 0);

  return (
    <Screen>
      <Heading kicker={t("today.kicker")} title={t("today.title")} />
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Tile
          label={t("today.pipeline")}
          value={formatCents(p.openCents, language)}
          meta={t("today.deals", { count: p.openCount })}
        />
        <Tile
          label={t("today.wonMonth")}
          value={formatCents(won.cents, language)}
          meta={t("today.deals", { count: won.count })}
        />
      </View>

      <Button
        label={t("today.newTask")}
        icon={<Plus size={18} color={c.onPrimary} strokeWidth={1.75} />}
        onPress={() => router.push("/task/edit")}
      />

      {tasks.isPending ? <ActivityIndicator color={c.accent} /> : null}
      {tasks.isError ? <Notice tone="error" text={t("today.loadError")} /> : null}
      {tasks.isSuccess && all.length === 0 ? <Text style={l.muted}>{t("today.empty")}</Text> : null}

      {grouped.map((g) => (
        <View key={g.bucket} style={{ gap: 8 }}>
          <Section title={`${t(g.label)} · ${g.tasks.length}`} />
          <Card style={l.list}>
            {g.tasks.map((k, i) => (
              <TaskRow
                key={k.id}
                task={k}
                first={i === 0}
                contactName={k.contactId ? names.get(k.contactId) : undefined}
              />
            ))}
          </Card>
        </View>
      ))}

      <Button variant="secondary" label={t("today.back")} onPress={() => void openPilot()} />
      <Button
        variant="ghost"
        label={t("today.signOut")}
        onPress={() => void supabase.auth.signOut()}
      />
    </Screen>
  );
}
