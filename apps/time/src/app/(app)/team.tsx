import {
  addDays,
  DateField,
  EmptyState,
  ErrorNotice,
  formatDate,
  formatMinutes,
  formatTime,
  isIsoDate,
  ListCard,
  ListRow,
  Page,
  PageHeader,
  parseHours,
  Section,
  SelectField,
  todayIso,
  useMembers,
  useOrg,
} from "@ra/kit";
import { ABSENCE_KINDS, type AbsenceKind, PUNCH_KINDS, type PunchKind } from "@ra/time-core";
import { Button, Card, confirm, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { Trash2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import {
  useAbsences,
  useAddPunch,
  useDeleteAbsence,
  useDeletePunch,
  usePunches,
  useSaveAbsence,
  useSaveSchedule,
  useSchedule,
} from "@/features/api";
import { language } from "@/i18n";

type DayRow = { on: boolean; start: string; end: string; brk: string };

function ScheduleEditor({ user }: { user: string }) {
  const { t } = useTranslation();
  const c = useTheme();
  const schedule = useSchedule(user);
  const save = useSaveSchedule();
  const [rows, setRows] = useState<DayRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const names = t("team.weekday", { returnObjects: true }) as string[];

  useEffect(() => {
    const base: DayRow[] = Array.from({ length: 8 }, () => ({
      on: false,
      start: "09:00",
      end: "17:00",
      brk: "60",
    }));
    for (const r of schedule.data ?? []) {
      base[r.weekday] = {
        on: true,
        start: r.start_time.slice(0, 5),
        end: r.end_time.slice(0, 5),
        brk: String(r.break_min),
      };
    }
    setRows(base);
  }, [schedule.data]);

  const submit = () => {
    setError(null);
    setSaved(false);
    const out: { weekday: number; start: string; end: string; break_min: number }[] = [];
    for (let d = 1; d <= 7; d += 1) {
      const r = rows[d];
      if (!r?.on) continue;
      if (parseHours(r.start) === null || parseHours(r.end) === null || !/^\d{1,3}$/.test(r.brk)) {
        setError(t("time.errors.invalid_schedule", { defaultValue: t("errors.invalid_schedule") }));
        return;
      }
      out.push({
        weekday: d,
        start: r.start.replace("h", ":"),
        end: r.end.replace("h", ":"),
        break_min: Number(r.brk),
      });
    }
    save.mutate({ user, rows: out }, { onSuccess: () => setSaved(true) });
  };

  const update = (d: number, patch: Partial<DayRow>) =>
    setRows((prev) => prev.map((r, i) => (i === d ? { ...r, ...patch } : r)));

  return (
    <Section title={t("team.schedule")}>
      <Card>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => {
          const r = rows[d];
          if (!r) return null;
          return (
            <View
              key={d}
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "flex-end",
                gap: space.sm,
              }}
            >
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: r.on }}
                onPress={() => update(d, { on: !r.on })}
                style={{ width: 110, paddingVertical: 12 }}
              >
                <Text style={[textStyles.label, { color: r.on ? c.text : c.textFaint }]}>
                  {r.on ? "☑" : "☐"} {names[d]}
                </Text>
              </Pressable>
              {r.on ? (
                <>
                  <View style={{ width: 90 }}>
                    <Field
                      label={t("team.start")}
                      value={r.start}
                      onChangeText={(v) => update(d, { start: v })}
                    />
                  </View>
                  <View style={{ width: 90 }}>
                    <Field
                      label={t("team.end")}
                      value={r.end}
                      onChangeText={(v) => update(d, { end: v })}
                    />
                  </View>
                  <View style={{ width: 100 }}>
                    <Field
                      label={t("team.breakMin")}
                      value={r.brk}
                      onChangeText={(v) => update(d, { brk: v })}
                      keyboardType="number-pad"
                    />
                  </View>
                </>
              ) : null}
            </View>
          );
        })}
        {error ? <Notice tone="error" text={error} /> : null}
        {saved ? <Notice text={t("kit.saved")} /> : null}
        <ErrorNotice error={save.error} appKey="time" />
        <Button label={t("team.saveSchedule")} onPress={submit} loading={save.isPending} />
      </Card>
    </Section>
  );
}

function Absences({ user }: { user: string }) {
  const { t } = useTranslation();
  const c = useTheme();
  const from = addDays(todayIso(), -60);
  const to = addDays(todayIso(), 120);
  const list = useAbsences(user, from, to);
  const save = useSaveAbsence();
  const del = useDeleteAbsence();
  const [day, setDay] = useState(todayIso());
  const [kind, setKind] = useState<AbsenceKind>("leave");
  const [duration, setDuration] = useState("7:00");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = () => {
    const minutes = parseHours(duration);
    if (!isIsoDate(day)) return setError(t("kit.invalidDate"));
    if (!minutes) return setError(t("kit.invalidNumber"));
    setError(null);
    save.mutate({ user, day, kind, minutes, note }, { onSuccess: () => setNote("") });
  };

  return (
    <Section title={t("team.absences")}>
      <Card>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          <View style={{ flexGrow: 1, flexBasis: 200 }}>
            <DateField label={t("team.day")} value={day} onChange={setDay} />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 160 }}>
            <SelectField<AbsenceKind>
              label={t("team.kind")}
              value={kind}
              onChange={setKind}
              options={ABSENCE_KINDS.map((k) => ({ value: k, label: t(`absence.${k}`) }))}
            />
          </View>
          <View style={{ width: 120 }}>
            <Field label={t("team.duration")} value={duration} onChangeText={setDuration} />
          </View>
        </View>
        <Field label={t("team.note")} value={note} onChangeText={setNote} maxLength={500} />
        {error ? <Notice tone="error" text={error} /> : null}
        <ErrorNotice error={save.error ?? del.error} appKey="time" />
        <Button
          variant="secondary"
          label={t("team.addAbsence")}
          onPress={add}
          loading={save.isPending}
        />
      </Card>
      {(list.data ?? []).length > 0 ? (
        <ListCard>
          {(list.data ?? []).map((a) => (
            <ListRow
              key={a.id}
              title={`${formatDate(a.day, language)} · ${t(`absence.${a.kind}`)}`}
              meta={[formatMinutes(a.minutes, language), a.source === "rh" ? "Ra RH" : "", a.note]
                .filter(Boolean)
                .join(" · ")}
              right={
                a.source === "time" ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("kit.delete")}
                    hitSlop={8}
                    onPress={() =>
                      confirm(t("kit.deleteConfirm"), t("kit.delete"), t("kit.cancel"), () =>
                        del.mutate(a.id),
                      )
                    }
                  >
                    <Trash2 size={18} color={c.danger} strokeWidth={1.75} />
                  </Pressable>
                ) : undefined
              }
            />
          ))}
        </ListCard>
      ) : null}
    </Section>
  );
}

function Corrections({ user }: { user: string }) {
  const { t } = useTranslation();
  const c = useTheme();
  const [day, setDay] = useState(todayIso());
  const [time, setTime] = useState("09:00");
  const [kind, setKind] = useState<PunchKind>("in");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const add = useAddPunch();
  const del = useDeletePunch();
  const punches = usePunches(
    user,
    isIsoDate(day) ? day : todayIso(),
    isIsoDate(day) ? day : todayIso(),
  );

  const submit = () => {
    const minutes = parseHours(time);
    if (!isIsoDate(day) || minutes === null) return setError(t("kit.invalidDate"));
    setError(null);
    const [y, m, d] = day.split("-").map(Number);
    const at = new Date(
      y ?? 2000,
      (m ?? 1) - 1,
      d ?? 1,
      Math.floor(minutes / 60),
      minutes % 60,
    ).toISOString();
    add.mutate({ user, kind, at, note }, { onSuccess: () => setNote("") });
  };

  return (
    <Section title={t("team.correction")}>
      <Card>
        <Text style={[textStyles.meta, { color: c.textSecondary }]}>
          {t("team.correctionHint")}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          <View style={{ flexGrow: 1, flexBasis: 200 }}>
            <DateField label={t("team.day")} value={day} onChange={setDay} />
          </View>
          <View style={{ width: 100 }}>
            <Field label="HH:MM" value={time} onChangeText={setTime} />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 160 }}>
            <SelectField<PunchKind>
              label={t("team.kind")}
              value={kind}
              onChange={setKind}
              options={PUNCH_KINDS.map((k) => ({ value: k, label: t(`punch.${k}`) }))}
            />
          </View>
        </View>
        <Field label={t("team.note")} value={note} onChangeText={setNote} maxLength={500} />
        {error ? <Notice tone="error" text={error} /> : null}
        <ErrorNotice error={add.error ?? del.error} appKey="time" />
        <Button
          variant="secondary"
          label={t("team.addPunch")}
          onPress={submit}
          loading={add.isPending}
        />
      </Card>
      {(punches.data ?? []).length > 0 ? (
        <ListCard>
          {(punches.data ?? []).map((p) => (
            <ListRow
              key={p.id}
              title={`${formatTime(p.at, language)} · ${t(`punch.${p.kind}`)}`}
              meta={p.source === "manual" ? `${t("clock.manual")} · ${p.note}` : undefined}
              right={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("team.deletePunch")}
                  hitSlop={8}
                  onPress={() =>
                    confirm(t("kit.deleteConfirm"), t("kit.delete"), t("kit.cancel"), () =>
                      del.mutate(p.id),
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
  );
}

/** Gestion de l'équipe : horaires, absences, corrections (managers). */
export default function Team() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const members = useMembers();
  const [user, setUser] = useState<string | null>(null);
  const options = (members.data ?? []).map((m) => ({
    value: m.user_id,
    label: m.label,
    hint: m.job_title,
  }));
  return (
    <Page narrow>
      <PageHeader title={t("team.title")} subtitle={t("team.subtitle")} />
      {!can("manager") ? (
        <EmptyState title={t("kit.needRole", { role: t("kit.roleManager") })} />
      ) : (
        <>
          <ErrorNotice error={members.error} />
          {members.data && members.data.length <= 1 ? <Notice text={t("team.noMembers")} /> : null}
          <SelectField
            label={t("team.member")}
            value={user}
            options={options}
            onChange={setUser}
            placeholder={t("team.pickMember")}
          />
          {user ? (
            <>
              <ScheduleEditor user={user} />
              <Absences user={user} />
              <Corrections user={user} />
            </>
          ) : null}
        </>
      )}
    </Page>
  );
}
