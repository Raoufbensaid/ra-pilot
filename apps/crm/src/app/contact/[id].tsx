/** Fiche d'un contact : coordonnées, journal, tâches et affaires. */
import { ACTIVITY_KINDS, type ActivityKind } from "@ra/crm-core";
import { Button, Card, confirm, Field, Notice, Text, useTheme } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronRight, Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import {
  useActivities,
  useAddActivity,
  useArchiveContact,
  useContacts,
  useDeals,
  useDeleteActivity,
  useTasks,
} from "@/features/api";
import { TaskRow } from "@/features/task-row";
import {
  BackLink,
  Chips,
  listStyles,
  Pill,
  Screen,
  Section,
  stageColors,
  statusColors,
  styles,
} from "@/features/ui";
import { language } from "@/i18n";
import { formatCents, formatDate, todayIso } from "@/lib/format";

export default function ContactScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const l = listStyles(c);
  const { id } = useLocalSearchParams<{ id: string }>();
  const contacts = useContacts();
  const tasks = useTasks();
  const deals = useDeals();
  const activities = useActivities(id);
  const addActivity = useAddActivity();
  const deleteActivity = useDeleteActivity();
  const archive = useArchiveContact();
  const [kind, setKind] = useState<ActivityKind>("call");
  const [body, setBody] = useState("");
  const [noteError, setNoteError] = useState(false);

  const contact = contacts.data?.find((ct) => ct.id === id);
  if (contacts.isPending) {
    return (
      <Screen>
        <ActivityIndicator color={c.accent} />
      </Screen>
    );
  }
  if (!contact) {
    return (
      <Screen>
        <BackLink label={t("contact.back")} href="/contacts" />
        <Notice tone="error" text={t("contact.notFound")} />
      </Screen>
    );
  }

  const myTasks = (tasks.data ?? []).filter((k) => k.contactId === contact.id);
  const myDeals = (deals.data ?? []).filter((d) => d.contactId === contact.id);
  const details = [contact.company, contact.email, contact.phone, contact.address].filter(Boolean);

  const note = () => {
    if (body.trim() === "") {
      setNoteError(true);
      return;
    }
    addActivity.mutate(
      { contactId: contact.id, kind, body: body.trim(), happenedOn: todayIso() },
      { onSuccess: () => setBody("") },
    );
  };

  return (
    <Screen>
      <BackLink label={t("contact.back")} href="/contacts" />
      <View style={{ gap: 6 }}>
        <Text style={s.title} accessibilityRole="header">
          {contact.name}
        </Text>
        <Pill label={t(`status.${contact.status}`)} colors={statusColors(c, contact.status)} />
      </View>

      {details.length > 0 || contact.notes ? (
        <Card>
          {details.map((d) => (
            <Text key={d} style={l.body} selectable>
              {d}
            </Text>
          ))}
          {contact.notes ? (
            <View style={{ gap: 2 }}>
              <Text style={s.fieldLabel}>{t("contact.notes")}</Text>
              <Text style={l.body}>{contact.notes}</Text>
            </View>
          ) : null}
        </Card>
      ) : null}

      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <View style={{ flexGrow: 1 }}>
          <Button
            variant="secondary"
            label={t("contact.edit")}
            onPress={() => router.push({ pathname: "/contact/edit", params: { id: contact.id } })}
          />
        </View>
        <View style={{ flexGrow: 1 }}>
          <Button
            variant="secondary"
            label={t("contact.archive")}
            onPress={() =>
              confirm(
                t("contact.archiveConfirm", { name: contact.name }),
                t("contact.archive"),
                t("contactForm.cancel"),
                () => archive.mutate(contact.id, { onSuccess: () => router.replace("/contacts") }),
              )
            }
          />
        </View>
      </View>

      <Section
        title={t("contact.tasks")}
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("contact.addTask")}
            hitSlop={8}
            onPress={() => router.push({ pathname: "/task/edit", params: { contact: contact.id } })}
          >
            <Plus size={20} color={c.accent} strokeWidth={1.75} />
          </Pressable>
        }
      />
      {myTasks.length === 0 ? (
        <Text style={l.meta}>{t("contact.tasksEmpty")}</Text>
      ) : (
        <Card style={l.list}>
          {myTasks.map((k, i) => (
            <TaskRow key={k.id} task={k} first={i === 0} />
          ))}
        </Card>
      )}

      <Section
        title={t("contact.deals")}
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("contact.addDeal")}
            hitSlop={8}
            onPress={() => router.push({ pathname: "/deal/edit", params: { contact: contact.id } })}
          >
            <Plus size={20} color={c.accent} strokeWidth={1.75} />
          </Pressable>
        }
      />
      {myDeals.length === 0 ? (
        <Text style={l.meta}>{t("contact.dealsEmpty")}</Text>
      ) : (
        <Card style={l.list}>
          {myDeals.map((d, i) => (
            <Pressable
              key={d.id}
              accessibilityRole="link"
              onPress={() => router.push({ pathname: "/deal/edit", params: { id: d.id } })}
              style={[l.row, i > 0 && l.divider]}
            >
              <View style={l.flex}>
                <Text style={l.name}>{d.title}</Text>
                <Text style={l.meta}>{formatCents(d.amountCents, language)}</Text>
              </View>
              <Pill label={t(`stage.${d.stage}`)} colors={stageColors(c, d.stage)} />
              <ChevronRight size={18} color={c.textFaint} strokeWidth={1.75} />
            </Pressable>
          ))}
        </Card>
      )}

      <Section title={t("contact.journal")} />
      <Card>
        <Chips
          value={kind}
          onChange={setKind}
          options={ACTIVITY_KINDS.map((k) => ({ value: k, label: t(`kind.${k}`) }))}
        />
        <Field
          label=""
          value={body}
          onChangeText={(v) => {
            setBody(v);
            setNoteError(false);
          }}
          placeholder={t("contact.notePlaceholder")}
          multiline
          error={noteError ? t("contact.noteError") : undefined}
        />
        <Button label={t("contact.addNote")} loading={addActivity.isPending} onPress={note} />
      </Card>
      {activities.isSuccess && activities.data.length === 0 ? (
        <Text style={l.meta}>{t("contact.journalEmpty")}</Text>
      ) : null}
      {(activities.data ?? []).length > 0 ? (
        <Card style={l.list}>
          {(activities.data ?? []).map((a, i) => (
            <View key={a.id} style={[l.row, i > 0 && l.divider, { alignItems: "flex-start" }]}>
              <View style={l.flex}>
                <Text style={l.meta}>
                  {t(`kind.${a.kind}`)} · {formatDate(a.happenedOn, language)}
                </Text>
                <Text style={l.body}>{a.body}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("contact.deleteActivity")}
                hitSlop={8}
                onPress={() =>
                  confirm(
                    t("contact.deleteActivityConfirm"),
                    t("contact.deleteActivity"),
                    t("contactForm.cancel"),
                    () => deleteActivity.mutate(a.id),
                  )
                }
              >
                <Trash2 size={16} color={c.textFaint} strokeWidth={1.75} />
              </Pressable>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
