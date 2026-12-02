import { DateField, ErrorNotice, parseEuros, SelectField, useMembers, useTeams } from "@ra/kit";
import { PROJECT_STATUSES, type ProjectStatus } from "@ra/project-core";
import { Button, Card, Field, Notice, space } from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { type Project, useSaveProject } from "./api";

const NONE = "__none__";
const euros = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

/** Création ou modification d'un projet. */
export function ProjectForm({
  project,
  onDone,
}: {
  project?: Project;
  onDone: (id: string) => void;
}) {
  const { t } = useTranslation();
  const members = useMembers();
  const teams = useTeams();
  const save = useSaveProject();
  const [f, setF] = useState({
    code: project?.code ?? "",
    name: project?.name ?? "",
    client_name: project?.client_name ?? "",
    description: project?.description ?? "",
    owner_user_id: project?.owner_user_id ?? "",
    team_id: project?.team_id ?? NONE,
    start_date: project?.start_date ?? "",
    due_date: project?.due_date ?? "",
    budget: euros(project?.budget_cents ?? 0),
    rate: euros(project?.hourly_rate_cents ?? 0),
    status: (project?.status ?? "planning") as ProjectStatus,
  });
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const half = { flexGrow: 1, flexBasis: 200 } as const;

  const submit = () => {
    const budget = f.budget.trim() ? parseEuros(f.budget) : 0;
    const rate = f.rate.trim() ? parseEuros(f.rate) : 0;
    if (!f.code.trim() || !f.name.trim() || budget === null || rate === null) {
      return setError(t("errors.invalid_project"));
    }
    setError(null);
    save.mutate(
      {
        id: project?.id ?? null,
        data: {
          code: f.code,
          name: f.name,
          client_name: f.client_name,
          description: f.description,
          owner_user_id: f.owner_user_id,
          team_id: f.team_id === NONE ? "" : f.team_id,
          start_date: f.start_date,
          due_date: f.due_date,
          budget_cents: budget,
          hourly_rate_cents: rate,
          status: f.status,
        },
      },
      { onSuccess: onDone },
    );
  };

  return (
    <Card>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <View style={half}>
          <Field
            label={t("projects.code")}
            value={f.code}
            onChangeText={(v) => set({ code: v.toUpperCase() })}
            maxLength={20}
            autoCapitalize="characters"
          />
        </View>
        <View style={half}>
          <Field
            label={t("projects.name")}
            value={f.name}
            onChangeText={(v) => set({ name: v })}
            maxLength={200}
          />
        </View>
        <View style={half}>
          <Field
            label={t("projects.client")}
            value={f.client_name}
            onChangeText={(v) => set({ client_name: v })}
            maxLength={200}
          />
        </View>
        <View style={half}>
          <SelectField
            label={t("projects.owner")}
            value={f.owner_user_id || null}
            onChange={(v) => set({ owner_user_id: v })}
            options={(members.data ?? []).map((m) => ({ value: m.user_id, label: m.label }))}
          />
        </View>
        <View style={half}>
          <SelectField
            label={t("projects.team")}
            value={f.team_id}
            onChange={(v) => set({ team_id: v })}
            options={[
              { value: NONE, label: t("projects.noTeam") },
              ...(teams.data ?? []).map((x) => ({ value: x.id, label: x.name })),
            ]}
          />
        </View>
        <View style={half}>
          <SelectField
            label={t("projects.projectStatus")}
            value={f.status}
            onChange={(v) => set({ status: v })}
            options={PROJECT_STATUSES.map((s) => ({ value: s, label: t(`projectStatus.${s}`) }))}
          />
        </View>
        <View style={half}>
          <DateField
            label={t("projects.start")}
            value={f.start_date}
            onChange={(v) => set({ start_date: v })}
          />
        </View>
        <View style={half}>
          <DateField
            label={t("projects.due")}
            value={f.due_date}
            onChange={(v) => set({ due_date: v })}
          />
        </View>
        <View style={half}>
          <Field
            label={t("projects.budget")}
            value={f.budget}
            onChangeText={(v) => set({ budget: v })}
            keyboardType="decimal-pad"
          />
        </View>
        <View style={half}>
          <Field
            label={t("projects.rate")}
            value={f.rate}
            onChangeText={(v) => set({ rate: v })}
            keyboardType="decimal-pad"
          />
        </View>
      </View>
      <Field
        label={t("projects.description")}
        value={f.description}
        onChangeText={(v) => set({ description: v })}
        multiline
        maxLength={5000}
      />
      {error ? <Notice tone="error" text={error} /> : null}
      <ErrorNotice error={save.error} appKey="project" />
      <Button label={t("projects.save")} onPress={submit} loading={save.isPending} />
    </Card>
  );
}
