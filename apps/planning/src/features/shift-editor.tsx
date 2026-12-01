/** Fenêtre de création / modification d'un créneau (managers). */
import {
  DateField,
  ErrorNotice,
  isIsoDate,
  parseHours,
  SelectField,
  useMembers,
  useTeams,
} from "@ra/kit";
import {
  Button,
  confirm,
  Field,
  Notice,
  radius,
  shadow,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { type Shift, useDeleteShift, useSaveShift } from "./api";

export interface EditorTarget {
  shift: Shift | null;
  day: string;
  user_id: string | null;
}

const NOBODY = "__nobody__";
const NO_TEAM = "__none__";

export function ShiftEditor({
  target,
  onClose,
}: {
  target: EditorTarget | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const members = useMembers();
  const teams = useTeams();
  const save = useSaveShift();
  const resetSave = save.reset;
  const del = useDeleteShift();
  const [form, setForm] = useState({
    user: NOBODY,
    team: NO_TEAM,
    day: "",
    start: "09:00",
    end: "17:00",
    brk: "60",
    label: "",
    note: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  useEffect(() => {
    if (!target) return;
    const s = target.shift;
    setForm({
      user: s?.user_id ?? target.user_id ?? NOBODY,
      team: s?.team_id ?? NO_TEAM,
      day: s?.day ?? target.day,
      start: s?.start_time.slice(0, 5) ?? "09:00",
      end: s?.end_time.slice(0, 5) ?? "17:00",
      brk: String(s?.break_min ?? 60),
      label: s?.label ?? "",
      note: s?.note ?? "",
    });
    setError(null);
    setWarnings([]);
    resetSave();
  }, [target, resetSave]);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = () => {
    const start = parseHours(form.start);
    const end = parseHours(form.end);
    if (!isIsoDate(form.day) || start === null || end === null || !/^\d{1,3}$/.test(form.brk)) {
      setError(t("errors.invalid_shift"));
      return;
    }
    setError(null);
    const hm = (m: number) =>
      `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    save.mutate(
      {
        id: target?.shift?.id ?? null,
        shift: {
          user_id: form.user === NOBODY ? null : form.user,
          team_id: form.team === NO_TEAM ? null : form.team,
          day: form.day,
          start_time: hm(start),
          end_time: hm(end),
          break_min: Number(form.brk),
          label: form.label.trim(),
          note: form.note.trim(),
        },
      },
      {
        onSuccess: (r) => {
          if (r.warnings.length > 0) setWarnings(r.warnings.map((w) => t(`warning.${w}`)));
          else onClose();
        },
      },
    );
  };

  return (
    <Modal visible={target !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.scrim}>
        <ScrollView contentContainerStyle={s.center} keyboardShouldPersistTaps="handled">
          <View style={[s.sheet, { backgroundColor: c.surface }]}>
            <Text style={[textStyles.title, { color: c.text }]}>{t("editor.title")}</Text>
            <SelectField
              label={t("editor.who")}
              value={form.user}
              onChange={set("user")}
              options={[
                { value: NOBODY, label: t("editor.nobody") },
                ...(members.data ?? []).map((m) => ({
                  value: m.user_id,
                  label: m.label,
                  hint: m.job_title,
                })),
              ]}
            />
            <SelectField
              label={t("editor.team")}
              value={form.team}
              onChange={set("team")}
              options={[
                { value: NO_TEAM, label: t("editor.noTeam") },
                ...(teams.data ?? []).map((tm) => ({ value: tm.id, label: tm.name })),
              ]}
            />
            <DateField label={t("editor.day")} value={form.day} onChange={set("day")} />
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Field label={t("editor.start")} value={form.start} onChangeText={set("start")} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label={t("editor.end")} value={form.end} onChangeText={set("end")} />
              </View>
            </View>
            <Field
              label={t("editor.breakMin")}
              value={form.brk}
              onChangeText={set("brk")}
              keyboardType="number-pad"
            />
            <Field
              label={t("editor.label")}
              value={form.label}
              onChangeText={set("label")}
              maxLength={80}
            />
            <Field
              label={t("editor.note")}
              value={form.note}
              onChangeText={set("note")}
              maxLength={500}
            />
            {error ? <Notice tone="error" text={error} /> : null}
            {warnings.length ? (
              <Notice text={t("editor.warnings", { list: warnings.join(", ") })} />
            ) : null}
            <ErrorNotice error={save.error ?? del.error} appKey="planning" />
            {warnings.length ? (
              <Button label={t("kit.close")} onPress={onClose} />
            ) : (
              <Button label={t("kit.save")} onPress={submit} loading={save.isPending} />
            )}
            {target?.shift ? (
              <Button
                variant="danger"
                label={t("editor.delete")}
                onPress={() =>
                  confirm(t("kit.deleteConfirm"), t("kit.delete"), t("kit.cancel"), () =>
                    del.mutate(target.shift?.id ?? "", { onSuccess: onClose }),
                  )
                }
              />
            ) : null}
            <Button variant="ghost" label={t("kit.cancel")} onPress={onClose} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(22, 25, 34, 0.45)" },
  center: { flexGrow: 1, justifyContent: "center", padding: space.lg },
  sheet: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.md,
    boxShadow: shadow.block,
  },
});
