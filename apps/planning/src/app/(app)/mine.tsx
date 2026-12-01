import { useSession } from "@ra/auth";
import {
  addDays,
  DateField,
  EmptyState,
  ErrorNotice,
  formatDate,
  formatMinutes,
  isIsoDate,
  ListCard,
  ListRow,
  Loading,
  Page,
  PageHeader,
  parseHours,
  Section,
  SelectField,
  todayIso,
  useMembers,
} from "@ra/kit";
import { Button, Card, confirm, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { Trash2 } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import {
  type Shift,
  useDeleteUnavailability,
  useRequestSwap,
  useSaveUnavailability,
  useShifts,
  useUnavailabilities,
} from "@/features/api";
import { language } from "@/i18n";

function SwapForm({ shift, onDone }: { shift: Shift; onDone: () => void }) {
  const { t } = useTranslation();
  const me = useSession().session?.user.id;
  const members = useMembers();
  const request = useRequestSwap();
  const [target, setTarget] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const options = (members.data ?? [])
    .filter((m) => m.user_id !== me)
    .map((m) => ({ value: m.user_id, label: m.label }));
  return (
    <View style={{ gap: space.sm, paddingBottom: space.md }}>
      <SelectField label={t("mine.swapTo")} value={target} options={options} onChange={setTarget} />
      <Field label={t("mine.swapNote")} value={note} onChangeText={setNote} maxLength={500} />
      <ErrorNotice error={request.error} appKey="planning" />
      <Button
        label={t("mine.send")}
        disabled={!target}
        loading={request.isPending}
        onPress={() =>
          target && request.mutate({ shift: shift.id, target, note }, { onSuccess: onDone })
        }
      />
    </View>
  );
}

/** Mes créneaux publiés, mes demandes d'échange et mes indisponibilités. */
export default function Mine() {
  const { t } = useTranslation();
  const c = useTheme();
  const me = useSession().session?.user.id;
  const from = todayIso();
  const to = addDays(from, 27);
  const shifts = useShifts(from, to);
  const unav = useUnavailabilities(addDays(from, -7), addDays(from, 120));
  const saveUnav = useSaveUnavailability();
  const delUnav = useDeleteUnavailability();
  const [swapFor, setSwapFor] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [day, setDay] = useState(todayIso());
  const [allDay, setAllDay] = useState(true);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("12:00");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mine = (shifts.data ?? []).filter((s) => s.user_id === me && s.status === "published");

  const addUnav = () => {
    const s = parseHours(start);
    const e = parseHours(end);
    if (!isIsoDate(day)) return setError(t("kit.invalidDate"));
    if (!allDay && (s === null || e === null || e <= s)) return setError(t("errors.invalid_time"));
    setError(null);
    saveUnav.mutate(
      { day, start: allDay ? null : start, end: allDay ? null : end, reason },
      { onSuccess: () => setReason("") },
    );
  };

  return (
    <Page narrow>
      <PageHeader title={t("mine.title")} subtitle={t("mine.subtitle")} />
      {shifts.isLoading ? <Loading /> : null}
      <ErrorNotice error={shifts.error} appKey="planning" />
      {sent ? <Notice text={t("mine.sent")} /> : null}
      {mine.length === 0 && !shifts.isLoading ? (
        <EmptyState title={t("mine.empty")} />
      ) : (
        <ListCard>
          {mine.map((s) => (
            <View key={s.id}>
              <ListRow
                title={`${formatDate(s.day, language)} · ${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}`}
                meta={[
                  s.label,
                  formatMinutes(s.minutes, language),
                  ...s.warnings.map((w) => t(`warning.${w}`)),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                right={
                  <Button
                    variant="ghost"
                    label={t("mine.swap")}
                    onPress={() => {
                      setSent(false);
                      setSwapFor(swapFor === s.id ? null : s.id);
                    }}
                  />
                }
              />
              {swapFor === s.id ? (
                <SwapForm
                  shift={s}
                  onDone={() => {
                    setSwapFor(null);
                    setSent(true);
                  }}
                />
              ) : null}
            </View>
          ))}
        </ListCard>
      )}

      <Section title={t("mine.unavailable")}>
        <Card>
          <DateField label={t("editor.day")} value={day} onChange={setDay} />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: allDay }}
            onPress={() => setAllDay(!allDay)}
          >
            <Text style={[textStyles.label, { color: c.text }]}>
              {allDay ? "☑" : "☐"} {t("mine.allDay")}
            </Text>
          </Pressable>
          {!allDay ? (
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Field label={t("mine.from")} value={start} onChangeText={setStart} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label={t("mine.to")} value={end} onChangeText={setEnd} />
              </View>
            </View>
          ) : null}
          <Field label={t("mine.reason")} value={reason} onChangeText={setReason} maxLength={300} />
          {error ? <Notice tone="error" text={error} /> : null}
          <ErrorNotice error={saveUnav.error ?? delUnav.error} appKey="planning" />
          <Button
            variant="secondary"
            label={t("mine.addUnavailable")}
            onPress={addUnav}
            loading={saveUnav.isPending}
          />
        </Card>
        {(unav.data ?? []).filter((u) => u.user_id === me).length > 0 ? (
          <ListCard>
            {(unav.data ?? [])
              .filter((u) => u.user_id === me)
              .map((u) => (
                <ListRow
                  key={u.id}
                  title={formatDate(u.day, language)}
                  meta={[
                    u.start_time
                      ? `${u.start_time.slice(0, 5)}–${u.end_time?.slice(0, 5)}`
                      : t("mine.allDay"),
                    u.reason,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  right={
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("kit.delete")}
                      hitSlop={8}
                      onPress={() =>
                        confirm(t("kit.deleteConfirm"), t("kit.delete"), t("kit.cancel"), () =>
                          delUnav.mutate(u.id),
                        )
                      }
                    >
                      <Trash2 size={18} color={c.danger} strokeWidth={1.75} />
                    </Pressable>
                  }
                />
              ))}
          </ListCard>
        ) : null}
      </Section>
    </Page>
  );
}
