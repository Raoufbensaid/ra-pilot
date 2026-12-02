import { CATEGORIES, type Category } from "@ra/expense-core";
import {
  centsToInput,
  EmptyState,
  ErrorNotice,
  Loading,
  Page,
  PageHeader,
  parseEuros,
  Section,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, Notice, Text, textStyles, useTheme } from "@ra/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSaveSettings, useSettings } from "@/features/api";
import { language } from "@/i18n";

const CAPPED = CATEGORIES.filter((c) => c !== "mileage");

/** Politique de dépenses (admins) : plafonds, justificatif, barème kilométrique. */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const settings = useSettings();
  const save = useSaveSettings();
  const [caps, setCaps] = useState<Record<string, string>>({});
  const [rates, setRates] = useState<Record<string, string>>({});
  const [threshold, setThreshold] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const s = settings.data;
    if (!s) return;
    setCaps(
      Object.fromEntries(
        CAPPED.map((k) => [
          k,
          s.caps[k] !== undefined ? centsToInput(s.caps[k] as number, language) : "",
        ]),
      ),
    );
    setRates(
      Object.fromEntries(
        ["3", "4", "5", "6", "7"].map((k) => [k, String(s.mileage_rates[k] ?? "")]),
      ),
    );
    setThreshold(centsToInput(s.receipt_above_cents, language));
  }, [settings.data]);

  if (!can("admin")) {
    return (
      <Page narrow>
        <PageHeader title={t("settings.title")} />
        <EmptyState title={t("kit.needRole", { role: t("kit.roleAdmin") })} />
      </Page>
    );
  }

  const submit = () => {
    setSaved(false);
    const outCaps: Partial<Record<Category, number>> = {};
    for (const k of CAPPED) {
      const v = caps[k]?.trim();
      if (!v) continue;
      const cents = parseEuros(v);
      if (cents === null) return setError(t("kit.invalidAmount"));
      outCaps[k] = cents;
    }
    const outRates: Record<string, number> = {};
    for (const k of ["3", "4", "5", "6", "7"]) {
      const n = Number((rates[k] ?? "").replace(",", "."));
      if (!(n >= 0 && n <= 5)) return setError(t("kit.invalidNumber"));
      outRates[k] = n;
    }
    const th = parseEuros(threshold);
    if (th === null) return setError(t("kit.invalidAmount"));
    setError(null);
    save.mutate(
      { caps: outCaps, mileage_rates: outRates, receipt_above_cents: th },
      { onSuccess: () => setSaved(true) },
    );
  };

  return (
    <Page narrow>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      {settings.isLoading ? <Loading /> : null}
      <Section title={t("settings.caps")}>
        <Card>
          {CAPPED.map((k) => (
            <Field
              key={k}
              label={t(`category.${k}`)}
              value={caps[k] ?? ""}
              onChangeText={(v) => setCaps((x) => ({ ...x, [k]: v }))}
              keyboardType="decimal-pad"
            />
          ))}
          <Field
            label={t("settings.receiptAbove")}
            value={threshold}
            onChangeText={setThreshold}
            keyboardType="decimal-pad"
          />
        </Card>
      </Section>
      <Section title={t("settings.rates")}>
        <Card>
          {["3", "4", "5", "6", "7"].map((k) => (
            <Field
              key={k}
              label={k === "7" ? t("settings.cv7") : t("settings.cv", { cv: k })}
              value={rates[k] ?? ""}
              onChangeText={(v) => setRates((x) => ({ ...x, [k]: v }))}
              keyboardType="decimal-pad"
            />
          ))}
          <Text style={[textStyles.meta, { color: c.textFaint }]}>{t("settings.note")}</Text>
        </Card>
      </Section>
      {error ? <Notice tone="error" text={error} /> : null}
      {saved ? <Notice text={t("kit.saved")} /> : null}
      <ErrorNotice error={save.error ?? settings.error} appKey="expense" />
      <Button label={t("kit.save")} onPress={submit} loading={save.isPending} />
    </Page>
  );
}
