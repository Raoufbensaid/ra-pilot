/** Créer ou modifier une tâche (relance), liée ou non à un contact. */
import { validateTask } from "@ra/crm-core";
import { Button, Card, confirm, Field, Notice } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useContacts, useDeleteTask, useSaveTask, useTasks } from "@/features/api";
import { addDays, DateField } from "@/features/date-field";
import { Chips, Heading, Screen } from "@/features/ui";
import { todayIso } from "@/lib/format";

export default function TaskEditor() {
  const { t } = useTranslation();
  const { id, contact } = useLocalSearchParams<{ id?: string; contact?: string }>();
  const tasks = useTasks();
  const contacts = useContacts();
  const save = useSaveTask();
  const remove = useDeleteTask();
  const today = todayIso();
  const [title, setTitle] = useState("");
  const [dueOn, setDueOn] = useState<string | null>(today);
  const [contactId, setContactId] = useState<string>(contact ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    if (!id || loaded) return;
    const found = tasks.data?.find((k) => k.id === id);
    if (found) {
      setTitle(found.title);
      setDueOn(found.dueOn);
      setContactId(found.contactId ?? "");
      setLoaded(true);
    }
  }, [id, loaded, tasks.data]);

  const submit = () => {
    const found = validateTask({ title, dueOn: dueOn ?? "" }).map((e) => `taskForm.errors.${e}`);
    setErrors(found);
    if (found.length > 0 || !dueOn) return;
    save.mutate(
      { id, contactId: contactId || null, title: title.trim(), dueOn },
      {
        onSuccess: () => router.back(),
        onError: () => setErrors(["taskForm.errors.save"]),
      },
    );
  };

  return (
    <Screen>
      <Heading
        kicker={t("tabs.today")}
        title={id ? t("taskForm.editTitle") : t("taskForm.newTitle")}
      />
      <Card>
        <Field
          label={t("taskForm.title")}
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            setErrors([]);
          }}
          placeholder={t("taskForm.titlePlaceholder")}
        />
        <DateField
          label={t("taskForm.due")}
          value={dueOn}
          onChange={setDueOn}
          fallback={today}
          emptyLabel={t("taskForm.other")}
          chooseLabel={t("taskForm.save")}
          cancelLabel={t("taskForm.cancel")}
          shortcuts={[
            { label: t("taskForm.today"), value: today },
            { label: t("taskForm.tomorrow"), value: addDays(today, 1) },
            { label: t("taskForm.nextWeek"), value: addDays(today, 7) },
          ]}
        />
        <Chips
          label={t("taskForm.contact")}
          value={contactId}
          onChange={setContactId}
          options={[
            { value: "", label: t("taskForm.noContact") },
            ...(contacts.data ?? []).map((ct) => ({ value: ct.id, label: ct.name })),
          ]}
        />
      </Card>
      {errors.map((e) => (
        <Notice key={e} tone="error" text={t(e)} />
      ))}
      <Button label={t("taskForm.save")} loading={save.isPending} onPress={submit} />
      {id ? (
        <Button
          variant="danger"
          label={t("taskForm.delete")}
          onPress={() =>
            confirm(t("taskForm.deleteConfirm"), t("taskForm.delete"), t("taskForm.cancel"), () =>
              remove.mutate(id, { onSuccess: () => router.back() }),
            )
          }
        />
      ) : null}
      <Button variant="ghost" label={t("taskForm.cancel")} onPress={() => router.back()} />
    </Screen>
  );
}
