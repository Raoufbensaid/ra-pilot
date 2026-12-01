/** Une tâche : case à cocher, titre, contact et date ; un appui l'ouvre. */
import { taskBucket } from "@ra/crm-core";
import { Text, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { Check } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { language } from "@/i18n";
import { formatDate, todayIso } from "@/lib/format";
import { type Task, useSetTaskDone } from "./api";
import { listStyles } from "./ui";

export function TaskRow({
  task,
  contactName,
  first,
}: {
  task: Task;
  contactName?: string;
  first: boolean;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = listStyles(c);
  const toggle = useSetTaskDone();
  const done = task.doneAt !== null;
  const late = taskBucket({ dueOn: task.dueOn, done }, todayIso()) === "overdue";
  return (
    <View style={[s.row, !first && s.divider]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={done ? t("task.markUndone") : t("task.markDone")}
        hitSlop={8}
        onPress={() => toggle.mutate({ id: task.id, done: !done })}
        style={{
          width: 24,
          height: 24,
          borderRadius: 7,
          borderWidth: 1.5,
          borderColor: done ? c.okInk : c.border,
          backgroundColor: done ? c.okBg : c.surface,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {done ? <Check size={15} color={c.okInk} strokeWidth={2.5} /> : null}
      </Pressable>
      <Pressable
        accessibilityRole="link"
        style={s.flex}
        onPress={() => router.push({ pathname: "/task/edit", params: { id: task.id } })}
      >
        <Text
          style={[
            s.body,
            done && { color: c.textFaint, textDecorationLine: "line-through" as const },
          ]}
        >
          {task.title}
        </Text>
        <Text style={[s.meta, late && { color: c.danger }]}>
          {formatDate(task.dueOn, language)}
          {contactName ? ` · ${contactName}` : ""}
        </Text>
      </Pressable>
    </View>
  );
}
