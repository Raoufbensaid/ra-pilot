import {
  EmptyState,
  ErrorNotice,
  formatMinutes,
  Loading,
  Page,
  PageHeader,
  parseHours,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, Notice, Text, textStyles, useTheme } from "@ra/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSaveSettings, useSettings } from "@/features/api";
import { language } from "@/i18n";

const hm = (m: number) => formatMinutes(m, "en").replace("h", ":");

/** Règles de calcul de l'organisation (admins). */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const settings = useSettings();
  const save = useSaveSettings();
  const [form, setForm] = useState({
    timezone: "",
    daily: "",
    weekly: "",
    tier1: "",
    rate1: "",
    rate2: "",
    tolerance: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const s = settings.data;
    if (!s) return;
    setForm({
      timezone: s.timezone,
      daily: hm(s.daily_target_min),
      weekly: hm(s.weekly_target_min),
      tier1: hm(s.ot_tier1_limit_min),
      rate1: String(s.ot_tier1_rate),
      rate2: String(s.ot_tier2_rate),
      tolerance: String(s.late_tolerance_min),
    });
  }, [settings.data]);

  if (!can("admin")) {
    return (
      <Page narrow>
        <PageHeader title={t("settings.title")} />
        <EmptyState title={t("kit.needRole", { role: t("kit.roleAdmin") })} />
      </Page>
    );
  }

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const parseWeek = (v: string) => {
    const m = /^(\d{1,3})[:h](\d{1,2})?$/.exec(v.trim());
    if (m) return Number(m[1]) * 60 + Number(m[2] ?? 0);
    return /^\d{1,3}$/.test(v.trim()) ? Number(v) * 60 : null;
  };

  const submit = () => {
    setSaved(false);
    const daily = parseHours(form.daily);
    const weekly = parseWeek(form.weekly);
    const tier1 = parseWeek(form.tier1);
    const nums = [form.rate1, form.rate2, form.tolerance].map((v) =>
      /^\d{1,3}$/.test(v.trim()) ? Number(v) : null,
    );
    if (daily === null || weekly === null || tier1 === null || nums.some((n) => n === null)) {
      setError(t("errors.invalid_settings"));
      return;
    }
    setError(null);
    save.mutate(
      {
        timezone: form.timezone.trim(),
        daily_target_min: daily,
        weekly_target_min: weekly,
        ot_tier1_limit_min: tier1,
        ot_tier1_rate: nums[0] as number,
        ot_tier2_rate: nums[1] as number,
        late_tolerance_min: nums[2] as number,
      },
      { onSuccess: () => setSaved(true) },
    );
  };

  return (
    <Page narrow>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      {settings.isLoading ? <Loading /> : null}
      <ErrorNotice error={settings.error} appKey="time" />
      <Card>
        <Field
          label={t("settings.timezone")}
          value={form.timezone}
          onChangeText={set("timezone")}
          autoCapitalize="none"
        />
        <Field label={t("settings.daily")} value={form.daily} onChangeText={set("daily")} />
        <Field label={t("settings.weekly")} value={form.weekly} onChangeText={set("weekly")} />
        <Field label={t("settings.tier1")} value={form.tier1} onChangeText={set("tier1")} />
        <Field
          label={t("settings.rate1")}
          value={form.rate1}
          onChangeText={set("rate1")}
          keyboardType="number-pad"
        />
        <Field
          label={t("settings.rate2")}
          value={form.rate2}
          onChangeText={set("rate2")}
          keyboardType="number-pad"
        />
        <Field
          label={t("settings.tolerance")}
          value={form.tolerance}
          onChangeText={set("tolerance")}
          keyboardType="number-pad"
        />
        {error ? <Notice tone="error" text={error} /> : null}
        {saved ? <Notice text={t("kit.saved")} /> : null}
        <ErrorNotice error={save.error} appKey="time" />
        <Button label={t("kit.save")} onPress={submit} loading={save.isPending} />
        <Text style={[textStyles.meta, { color: c.textFaint }]}>{t("settings.note")}</Text>
        <Text style={[textStyles.meta, { color: c.textFaint }]}>
          {language === "fr"
            ? "Ex. : 35:00, 43:00, Europe/Paris"
            : "E.g. 35:00, 43:00, Europe/Paris"}
        </Text>
      </Card>
    </Page>
  );
}
