import {
  EmptyState,
  ErrorNotice,
  ListCard,
  ListRow,
  Page,
  PageHeader,
  Section,
  SelectField,
  useMembers,
  useOrg,
} from "@ra/kit";
import { CATEGORIES, PRIORITIES, type Priority } from "@ra/support-core";
import { Button, Card, Field, Notice, space, Text, textStyles, useTheme } from "@ra/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import {
  publicUrl,
  useDeleteRule,
  useRotateKey,
  useRules,
  useSaveRule,
  useSaveSettings,
  useSettings,
} from "@/features/api";

const KEEP = "__keep__";

function Rules() {
  const { t } = useTranslation();
  const members = useMembers();
  const rules = useRules(true);
  const save = useSaveRule();
  const remove = useDeleteRule();
  const [f, setF] = useState({
    name: "",
    keyword: "",
    set_category: KEEP,
    set_priority: KEEP,
    set_assignee: KEEP,
  });
  const clean = (v: string) => (v === KEEP ? "" : v);
  return (
    <Section title={t("settings.rules")}>
      <Card>
        <Text style={textStyles.meta}>{t("settings.rulesHint")}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          <View style={{ flexGrow: 1, flexBasis: 180 }}>
            <Field
              label={t("settings.ruleName")}
              value={f.name}
              onChangeText={(v) => setF({ ...f, name: v })}
              maxLength={200}
            />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 180 }}>
            <Field
              label={t("settings.keyword")}
              value={f.keyword}
              onChangeText={(v) => setF({ ...f, keyword: v })}
              maxLength={100}
            />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 160 }}>
            <SelectField
              label={t("settings.setCategory")}
              value={f.set_category}
              onChange={(v) => setF({ ...f, set_category: v })}
              options={[
                { value: KEEP, label: t("settings.keep") },
                ...CATEGORIES.map((x) => ({ value: x, label: t(`category.${x}`) })),
              ]}
            />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 160 }}>
            <SelectField
              label={t("settings.setPriority")}
              value={f.set_priority}
              onChange={(v) => setF({ ...f, set_priority: v })}
              options={[
                { value: KEEP, label: t("settings.keep") },
                ...PRIORITIES.map((x) => ({ value: x, label: t(`priority.${x}`) })),
              ]}
            />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 160 }}>
            <SelectField
              label={t("settings.setAssignee")}
              value={f.set_assignee}
              onChange={(v) => setF({ ...f, set_assignee: v })}
              options={[
                { value: KEEP, label: t("settings.keep") },
                ...(members.data ?? []).map((m) => ({ value: m.user_id, label: m.label })),
              ]}
            />
          </View>
        </View>
        <ErrorNotice error={save.error ?? remove.error ?? rules.error} appKey="support" />
        <Button
          label={t("settings.addRule")}
          loading={save.isPending}
          onPress={() =>
            save.mutate(
              {
                name: f.name,
                keyword: f.keyword,
                set_category: clean(f.set_category),
                set_priority: clean(f.set_priority),
                set_assignee: clean(f.set_assignee),
              },
              {
                onSuccess: () =>
                  setF({
                    name: "",
                    keyword: "",
                    set_category: KEEP,
                    set_priority: KEEP,
                    set_assignee: KEEP,
                  }),
              },
            )
          }
        />
      </Card>
      {(rules.data ?? []).length ? (
        <ListCard>
          {(rules.data ?? []).map((r) => (
            <ListRow
              key={r.id}
              title={`${r.name} · « ${r.keyword} »`}
              meta={[
                r.set_category ? t(`category.${r.set_category}`) : "",
                r.set_priority ? t(`priority.${r.set_priority}`) : "",
                r.assignee_label,
              ]
                .filter(Boolean)
                .join(" · ")}
              right={
                <Button
                  variant="ghost"
                  label={t("settings.delete")}
                  onPress={() => remove.mutate(r.id)}
                />
              }
            />
          ))}
        </ListCard>
      ) : null}
    </Section>
  );
}

function FormAndSla() {
  const { t } = useTranslation();
  const c = useTheme();
  const settings = useSettings();
  const save = useSaveSettings();
  const rotate = useRotateKey();
  const [form, setForm] = useState(true);
  const [sla, setSla] = useState<Record<Priority, string>>({
    low: "",
    normal: "",
    high: "",
    urgent: "",
  });
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const s = settings.data;
    if (!s) return;
    setForm(s.form_enabled);
    setSla({
      low: String(s.sla.low / 60).replace(".", ","),
      normal: String(s.sla.normal / 60).replace(".", ","),
      high: String(s.sla.high / 60).replace(".", ","),
      urgent: String(s.sla.urgent / 60).replace(".", ","),
    });
  }, [settings.data]);
  const key = settings.data?.public_key;
  return (
    <>
      <Section title={t("settings.form")}>
        <Card>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: form }}
            onPress={() => setForm(!form)}
          >
            <Text style={[textStyles.body, { color: c.text }]}>
              {form ? "☑" : "☐"} {t("settings.formEnabled")}
            </Text>
          </Pressable>
          {key ? (
            <>
              <Text style={[textStyles.meta, { color: c.textSecondary }]}>
                {t("settings.formLink")}
              </Text>
              <Text selectable style={[textStyles.label, { color: c.text }]}>
                {publicUrl(`/f/${key}`)}
              </Text>
              <Button
                variant="ghost"
                label={t("settings.rotate")}
                loading={rotate.isPending}
                onPress={() => rotate.mutate()}
              />
            </>
          ) : null}
        </Card>
      </Section>
      <Section title={t("settings.sla")}>
        <Card>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {PRIORITIES.map((p) => (
              <View key={p} style={{ flexGrow: 1, flexBasis: 120 }}>
                <Field
                  label={t(`priority.${p}`)}
                  value={sla[p]}
                  onChangeText={(v) => setSla({ ...sla, [p]: v })}
                  keyboardType="decimal-pad"
                />
              </View>
            ))}
          </View>
          {saved ? <Notice tone="info" text={t("settings.saved")} /> : null}
          <ErrorNotice error={save.error ?? rotate.error} appKey="support" />
          <Button
            label={t("settings.save")}
            loading={save.isPending}
            onPress={() => {
              const m = (v: string) => Math.round(Number(v.replace(",", ".")) * 60);
              save.mutate(
                {
                  form,
                  sla: {
                    low: m(sla.low),
                    normal: m(sla.normal),
                    high: m(sla.high),
                    urgent: m(sla.urgent),
                  },
                },
                { onSuccess: () => setSaved(true) },
              );
            }}
          />
        </Card>
      </Section>
    </>
  );
}

export default function SupportSettings() {
  const { t } = useTranslation();
  const { can } = useOrg();
  if (!can("manager"))
    return (
      <Page narrow>
        <EmptyState title={t("settings.adminOnly")} />
      </Page>
    );
  return (
    <Page narrow>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      {can("admin") ? <FormAndSla /> : <Notice tone="info" text={t("settings.adminOnly")} />}
      <Rules />
    </Page>
  );
}
