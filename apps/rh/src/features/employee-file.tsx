/**
 * Fiche d'un collaborateur : identité, informations personnelles, contrats,
 * soldes de congés, entretiens, compétences, formations, arrivée / départ,
 * historique. N'affiche que ce que la base renvoie pour le rôle de la personne.
 */
import {
  Badge,
  centsToInput,
  DateField,
  ErrorNotice,
  formatCents,
  formatDate,
  formatMinutes,
  isIsoDate,
  ListCard,
  ListRow,
  Loading,
  parseEuros,
  parseHours,
  Section,
  SelectField,
  useMembers,
  useOrg,
} from "@ra/kit";
import {
  CONTRACT_KINDS,
  type ContractKind,
  EMPLOYEE_STATUSES,
  REVIEW_KINDS,
  type ReviewKind,
} from "@ra/rh-core";
import { Button, Card, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { language } from "@/i18n";
import {
  type Employee,
  useAddTask,
  useBalances,
  useContracts,
  useEmployee,
  useHistory,
  useReviews,
  useSaveBalance,
  useSaveContract,
  useSaveEmployee,
  useSaveReview,
  useSaveSkills,
  useSaveTraining,
  useSetDeparture,
  useSkills,
  useTasks,
  useToggleTask,
  useTrainings,
} from "./api";

const NONE = "__none__";
type Form = Record<string, string>;

function fromEmployee(e: Employee | undefined): Form {
  return {
    first_name: e?.first_name ?? "",
    last_name: e?.last_name ?? "",
    user_id: e?.user_id ?? NONE,
    job_title: e?.job_title ?? "",
    department: e?.department ?? "",
    manager_user_id: e?.manager_user_id ?? NONE,
    hire_date: e?.hire_date ?? "",
    probation_end: e?.probation_end ?? "",
    status: e?.status ?? "onboarding",
    email: e?.email ?? "",
    phone: e?.phone ?? "",
    birth_date: e?.birth_date ?? "",
    address: e?.address ?? "",
    emergency_contact: e?.emergency_contact ?? "",
  };
}

/** Formulaire d'identité (création ou modification), réservé à l'admin RH. */
export function IdentityForm({
  employee,
  onSaved,
}: {
  employee?: Employee;
  onSaved?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const members = useMembers();
  const save = useSaveEmployee();
  const [form, setForm] = useState<Form>(fromEmployee(employee));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setForm(fromEmployee(employee)), [employee]);
  const set = (k: string) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const people = (members.data ?? []).map((m) => ({
    value: m.user_id,
    label: m.label,
    hint: m.job_title,
  }));

  const submit = () => {
    setSaved(false);
    for (const k of ["hire_date", "probation_end", "birth_date"]) {
      if (form[k] && !isIsoDate(form[k] ?? "")) return setError(t("kit.invalidDate"));
    }
    if (!form.first_name?.trim() || !form.last_name?.trim()) return setError(t("kit.required"));
    setError(null);
    const data: Record<string, unknown> = { ...form };
    for (const k of ["user_id", "manager_user_id"]) if (data[k] === NONE) data[k] = "";
    save.mutate(
      { id: employee?.id ?? null, data },
      {
        onSuccess: (id) => {
          setSaved(true);
          onSaved?.(id);
        },
      },
    );
  };

  return (
    <Card>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <View style={{ flexGrow: 1, flexBasis: 200 }}>
          <Field
            label={t("person.firstName")}
            value={form.first_name ?? ""}
            onChangeText={set("first_name")}
            maxLength={80}
          />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 200 }}>
          <Field
            label={t("person.lastName")}
            value={form.last_name ?? ""}
            onChangeText={set("last_name")}
            maxLength={80}
          />
        </View>
      </View>
      <SelectField
        label={t("person.account")}
        value={form.user_id ?? NONE}
        onChange={set("user_id")}
        options={[{ value: NONE, label: t("person.noAccount") }, ...people]}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <View style={{ flexGrow: 1, flexBasis: 200 }}>
          <Field
            label={t("person.jobTitle")}
            value={form.job_title ?? ""}
            onChangeText={set("job_title")}
          />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 200 }}>
          <Field
            label={t("person.department")}
            value={form.department ?? ""}
            onChangeText={set("department")}
          />
        </View>
      </View>
      <SelectField
        label={t("person.manager")}
        value={form.manager_user_id ?? NONE}
        onChange={set("manager_user_id")}
        options={[{ value: NONE, label: t("person.noManager") }, ...people]}
      />
      <DateField
        label={t("person.hireDate")}
        value={form.hire_date ?? ""}
        onChange={set("hire_date")}
      />
      <DateField
        label={t("person.probationEnd")}
        value={form.probation_end ?? ""}
        onChange={set("probation_end")}
      />
      <SelectField
        label={t("person.status")}
        value={form.status ?? "onboarding"}
        onChange={set("status")}
        options={EMPLOYEE_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))}
      />
      <Text style={[textStyles.kicker, { marginTop: space.sm }]}>{t("person.private")}</Text>
      <Field
        label={t("person.email")}
        value={form.email ?? ""}
        onChangeText={set("email")}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <Field
        label={t("person.phone")}
        value={form.phone ?? ""}
        onChangeText={set("phone")}
        keyboardType="phone-pad"
      />
      <DateField
        label={t("person.birthDate")}
        value={form.birth_date ?? ""}
        onChange={set("birth_date")}
      />
      <Field
        label={t("person.address")}
        value={form.address ?? ""}
        onChangeText={set("address")}
        maxLength={500}
      />
      <Field
        label={t("person.emergency")}
        value={form.emergency_contact ?? ""}
        onChangeText={set("emergency_contact")}
        maxLength={300}
      />
      {error ? <Notice tone="error" text={error} /> : null}
      {saved ? <Notice text={t("person.saved")} /> : null}
      <ErrorNotice error={save.error} appKey="rh" />
      <Button label={t("kit.save")} onPress={submit} loading={save.isPending} />
    </Card>
  );
}

function Identity({ e }: { e: Employee }) {
  const { t } = useTranslation();
  const c = useTheme();
  const rows: [string, string | null | undefined][] = [
    [t("person.jobTitle"), e.job_title],
    [t("person.department"), e.department],
    [t("person.manager"), e.manager_label],
    [t("person.hireDate"), e.hire_date ? formatDate(e.hire_date, language) : ""],
    [t("person.probationEnd"), e.probation_end ? formatDate(e.probation_end, language) : ""],
  ];
  if (e.private) {
    rows.push(
      [t("person.email"), e.email],
      [t("person.phone"), e.phone],
      [t("person.birthDate"), e.birth_date ? formatDate(e.birth_date, language) : ""],
      [t("person.address"), e.address],
      [t("person.emergency"), e.emergency_contact],
    );
  }
  return (
    <Card>
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <View
            key={k}
            style={{ flexDirection: "row", justifyContent: "space-between", gap: space.md }}
          >
            <Text style={[textStyles.meta, { color: c.textSecondary }]}>{k}</Text>
            <Text style={[textStyles.body, { color: c.text, flexShrink: 1, textAlign: "right" }]}>
              {v}
            </Text>
          </View>
        ))}
      {!e.private ? (
        <Text style={[textStyles.meta, { color: c.textFaint }]}>{t("person.privateHidden")}</Text>
      ) : null}
    </Card>
  );
}

function Contracts({ e }: { e: Employee }) {
  const { t } = useTranslation();
  const { can } = useOrg();
  const list = useContracts(e.id, e.private);
  const save = useSaveContract();
  const [kind, setKind] = useState<ContractKind>("cdi");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [weekly, setWeekly] = useState("35:00");
  const [salary, setSalary] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!e.private) return null;
  const add = () => {
    const w = /^(\d{1,2})[:h](\d{2})$/.exec(weekly.trim());
    const cents = salary.trim() ? parseEuros(salary) : null;
    if (!isIsoDate(start) || (end && !isIsoDate(end))) return setError(t("kit.invalidDate"));
    if (!w || (salary.trim() && cents === null)) return setError(t("kit.invalidNumber"));
    setError(null);
    save.mutate({
      employee: e.id,
      data: {
        kind,
        start_date: start,
        end_date: end,
        weekly_minutes: Number(w[1]) * 60 + Number(w[2]),
        gross_monthly_cents: cents ?? "",
      },
    });
  };
  return (
    <Section title={t("person.contracts")}>
      {(list.data ?? []).length ? (
        <ListCard>
          {(list.data ?? []).map((ct) => (
            <ListRow
              key={ct.id}
              title={`${t(`contract.${ct.kind}`)} · ${formatDate(ct.start_date, language)}${ct.end_date ? ` → ${formatDate(ct.end_date, language)}` : ""}`}
              meta={[
                `${formatMinutes(ct.weekly_minutes, language)} / sem.`,
                ct.gross_monthly_cents !== null
                  ? formatCents(ct.gross_monthly_cents, language)
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            />
          ))}
        </ListCard>
      ) : null}
      {can("admin") ? (
        <Card>
          <SelectField<ContractKind>
            label={t("person.kind")}
            value={kind}
            onChange={setKind}
            options={CONTRACT_KINDS.map((k) => ({ value: k, label: t(`contract.${k}`) }))}
          />
          <DateField label={t("person.start")} value={start} onChange={setStart} />
          <DateField label={t("person.end")} value={end} onChange={setEnd} />
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Field label={t("person.weekly")} value={weekly} onChangeText={setWeekly} />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label={t("person.salary")}
                value={salary}
                onChangeText={setSalary}
                keyboardType="decimal-pad"
              />
            </View>
          </View>
          {error ? <Notice tone="error" text={error} /> : null}
          <ErrorNotice error={save.error} appKey="rh" />
          <Button
            variant="secondary"
            label={t("person.addContract")}
            onPress={add}
            loading={save.isPending}
          />
        </Card>
      ) : null}
    </Section>
  );
}

function Balances({ e }: { e: Employee }) {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const year = new Date().getFullYear();
  const list = useBalances(e.id, year);
  const save = useSaveBalance();
  const [edit, setEdit] = useState<Record<string, string>>({});
  return (
    <Section title={t("person.balances", { year })}>
      <Card>
        {(list.data ?? []).map((b) => (
          <View key={b.kind} style={{ gap: space.xs }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={[textStyles.label, { color: c.text }]}>{t(`leaveKind.${b.kind}`)}</Text>
              <Text style={[textStyles.label, { color: c.text }]}>
                {t("person.remaining")} {Number(b.allowance) - Number(b.taken)} j
              </Text>
            </View>
            <Text style={[textStyles.meta, { color: c.textFaint }]}>
              {t("person.allowance")} {b.allowance} · {t("person.taken")} {b.taken} ·{" "}
              {t("person.pendingDays")} {b.pending}
            </Text>
            {can("admin") ? (
              <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-end" }}>
                <View style={{ width: 120 }}>
                  <Field
                    label={t("person.setAllowance")}
                    value={edit[b.kind] ?? String(b.allowance)}
                    onChangeText={(v) => setEdit((x) => ({ ...x, [b.kind]: v }))}
                    keyboardType="decimal-pad"
                  />
                </View>
                <Button
                  variant="ghost"
                  label={t("kit.save")}
                  onPress={() => {
                    const days = Number((edit[b.kind] ?? String(b.allowance)).replace(",", "."));
                    if (!Number.isNaN(days))
                      save.mutate({ employee: e.id, kind: b.kind, year, days });
                  }}
                />
              </View>
            ) : null}
          </View>
        ))}
        <ErrorNotice error={list.error ?? save.error} appKey="rh" />
      </Card>
    </Section>
  );
}

function Reviews({ e }: { e: Employee }) {
  const { t } = useTranslation();
  const { can } = useOrg();
  const list = useReviews(e.id);
  const save = useSaveReview();
  const [kind, setKind] = useState<ReviewKind>("annual");
  const [day, setDay] = useState("");
  const [summary, setSummary] = useState("");
  const [objectives, setObjectives] = useState("");
  return (
    <Section title={t("person.reviews")}>
      {(list.data ?? []).length ? (
        <ListCard>
          {(list.data ?? []).map((r) => (
            <ListRow
              key={r.id}
              title={`${t(`review.${r.kind}`)} · ${formatDate(r.scheduled_on, language)}`}
              meta={[r.reviewer_label, r.summary, r.objectives].filter(Boolean).join(" · ")}
              right={
                <Badge
                  label={t(`reviewStatus.${r.status}`)}
                  tone={r.status === "done" ? "ok" : "neutral"}
                />
              }
            />
          ))}
        </ListCard>
      ) : null}
      {can("admin") ? (
        <Card>
          <SelectField<ReviewKind>
            label={t("person.kind")}
            value={kind}
            onChange={setKind}
            options={REVIEW_KINDS.map((k) => ({ value: k, label: t(`review.${k}`) }))}
          />
          <DateField label={t("person.start")} value={day} onChange={setDay} />
          <Field
            label={t("person.summary")}
            value={summary}
            onChangeText={setSummary}
            multiline
            maxLength={5000}
          />
          <Field
            label={t("person.objectives")}
            value={objectives}
            onChangeText={setObjectives}
            multiline
            maxLength={5000}
          />
          <ErrorNotice error={save.error} appKey="rh" />
          <Button
            variant="secondary"
            label={t("person.addReview")}
            loading={save.isPending}
            onPress={() =>
              isIsoDate(day) &&
              save.mutate({
                employee: e.id,
                id: null,
                data: { kind, scheduled_on: day, summary, objectives },
              })
            }
          />
        </Card>
      ) : null}
    </Section>
  );
}

function SkillsAndTrainings({ e }: { e: Employee }) {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const skills = useSkills(e.id);
  const trainings = useTrainings(e.id);
  const saveSkills = useSaveSkills();
  const saveTraining = useSaveTraining();
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState("");
  const [start, setStart] = useState("");
  const [hours, setHours] = useState("7");
  const [cost, setCost] = useState("");
  useEffect(
    () => setText((skills.data ?? []).map((s) => `${s.name} : ${s.level}`).join("\n")),
    [skills.data],
  );
  const parseSkills = () =>
    text
      .split("\n")
      .map((l) => /^(.+?)\s*:\s*([1-5])$/.exec(l.trim()))
      .filter((m): m is RegExpExecArray => m !== null)
      .map((m) => ({ name: (m[1] ?? "").trim(), level: Number(m[2]) }));
  return (
    <>
      <Section title={t("person.skills")}>
        <Card>
          {can("manager") ? (
            <>
              <Text style={[textStyles.meta, { color: c.textFaint }]}>
                {t("person.skillsHint")}
              </Text>
              <Field label={t("person.skills")} value={text} onChangeText={setText} multiline />
              <ErrorNotice error={saveSkills.error} appKey="rh" />
              <Button
                variant="secondary"
                label={t("person.saveSkills")}
                loading={saveSkills.isPending}
                onPress={() => saveSkills.mutate({ employee: e.id, skills: parseSkills() })}
              />
            </>
          ) : (
            (skills.data ?? []).map((s) => (
              <Text key={s.name} style={[textStyles.body, { color: c.text }]}>
                {s.name} · {"●".repeat(s.level)}
                {"○".repeat(5 - s.level)}
              </Text>
            ))
          )}
        </Card>
      </Section>
      <Section title={t("person.trainings")}>
        {(trainings.data ?? []).length ? (
          <ListCard>
            {(trainings.data ?? []).map((tr) => (
              <ListRow
                key={tr.id}
                title={tr.title}
                meta={[
                  tr.provider,
                  formatDate(tr.start_date, language),
                  `${tr.hours} h`,
                  tr.cost_cents !== undefined ? formatCents(tr.cost_cents, language) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                right={
                  <Badge
                    label={t(`training.${tr.status}`)}
                    tone={tr.status === "done" ? "ok" : "neutral"}
                  />
                }
              />
            ))}
          </ListCard>
        ) : null}
        {can("admin") ? (
          <Card>
            <Field
              label={t("person.title")}
              value={title}
              onChangeText={setTitle}
              maxLength={200}
            />
            <Field
              label={t("person.provider")}
              value={provider}
              onChangeText={setProvider}
              maxLength={200}
            />
            <DateField label={t("person.start")} value={start} onChange={setStart} />
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Field
                  label={t("person.hours")}
                  value={hours}
                  onChangeText={setHours}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label={t("person.cost")}
                  value={cost}
                  onChangeText={setCost}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
            <ErrorNotice error={saveTraining.error} appKey="rh" />
            <Button
              variant="secondary"
              label={t("person.addTraining")}
              loading={saveTraining.isPending}
              onPress={() =>
                isIsoDate(start) &&
                title.trim() &&
                saveTraining.mutate({
                  employee: e.id,
                  data: {
                    title,
                    provider,
                    start_date: start,
                    hours: Number(hours.replace(",", ".")) || 0,
                    cost_cents: parseEuros(cost) ?? 0,
                  },
                })
              }
            />
          </Card>
        ) : null}
      </Section>
    </>
  );
}

function Checklist({ e, phase }: { e: Employee; phase: "onboarding" | "offboarding" }) {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const show =
    phase === "onboarding"
      ? e.status === "onboarding"
      : e.status === "leaving" || e.status === "left";
  const tasks = useTasks(e.id, phase, show && can("manager"));
  const toggle = useToggleTask();
  const add = useAddTask();
  const [title, setTitle] = useState("");
  if (!show || !can("manager")) return null;
  return (
    <Section title={t(`person.${phase}`)}>
      <Card>
        {(tasks.data ?? []).map((task) => (
          <Pressable
            key={task.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: task.done }}
            onPress={() => toggle.mutate({ id: task.id, done: !task.done })}
            style={{ paddingVertical: 6 }}
          >
            <Text style={[textStyles.body, { color: task.done ? c.textFaint : c.text }]}>
              {task.done ? "☑" : "☐"} {task.title}
            </Text>
          </Pressable>
        ))}
        <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <Field
              label={t("person.addTask")}
              value={title}
              onChangeText={setTitle}
              maxLength={200}
            />
          </View>
          <Button
            variant="ghost"
            label={t("kit.add")}
            onPress={() =>
              title.trim() &&
              add.mutate({ employee: e.id, phase, title }, { onSuccess: () => setTitle("") })
            }
          />
        </View>
      </Card>
    </Section>
  );
}

function Departure({ e }: { e: Employee }) {
  const { t } = useTranslation();
  const { can } = useOrg();
  const set = useSetDeparture();
  const [day, setDay] = useState(e.end_date ?? "");
  const [reason, setReason] = useState(e.end_reason ?? "");
  if (!can("admin")) return null;
  return (
    <Section title={t("person.departure")}>
      <Card>
        <DateField label={t("person.endDate")} value={day} onChange={setDay} />
        <Field
          label={t("person.endReason")}
          value={reason}
          onChangeText={setReason}
          maxLength={300}
        />
        <ErrorNotice error={set.error} appKey="rh" />
        <Button
          variant="secondary"
          label={t("person.setDeparture")}
          loading={set.isPending}
          onPress={() => isIsoDate(day) && set.mutate({ id: e.id, end: day, reason })}
        />
      </Card>
    </Section>
  );
}

function History({ e }: { e: Employee }) {
  const { t } = useTranslation();
  const { can } = useOrg();
  const list = useHistory(e.id, can("admin"));
  if (!can("admin") || !(list.data ?? []).length) return null;
  return (
    <Section title={t("person.history")}>
      <ListCard>
        {(list.data ?? []).slice(0, 30).map((h) => (
          <ListRow
            key={`${h.at}-${h.action}`}
            title={h.action}
            meta={`${new Date(h.at).toLocaleString(language)} · ${h.by}`}
          />
        ))}
      </ListCard>
    </Section>
  );
}

export function EmployeeFile({ id }: { id: string }) {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const emp = useEmployee(id);
  const [editing, setEditing] = useState(false);
  if (emp.isLoading) return <Loading />;
  if (!emp.data) return <ErrorNotice error={emp.error} appKey="rh" />;
  const e = emp.data;
  return (
    <View style={{ gap: space.lg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
        <Text style={[textStyles.display, { color: c.text }]} accessibilityRole="header">
          {e.first_name} {e.last_name}
        </Text>
        <Badge
          label={t(`status.${e.status}`)}
          tone={e.status === "active" ? "ok" : e.status === "left" ? "neutral" : "warning"}
        />
        {can("admin") ? (
          <Button
            variant="ghost"
            label={editing ? t("kit.close") : t("kit.edit")}
            onPress={() => setEditing(!editing)}
          />
        ) : null}
      </View>
      {editing ? (
        <IdentityForm employee={e} onSaved={() => setEditing(false)} />
      ) : (
        <Identity e={e} />
      )}
      <Contracts e={e} />
      <Balances e={e} />
      <Reviews e={e} />
      <SkillsAndTrainings e={e} />
      <Checklist e={e} phase="onboarding" />
      <Checklist e={e} phase="offboarding" />
      <Departure e={e} />
      <History e={e} />
    </View>
  );
}

export { centsToInput, formatMinutes, parseHours };
