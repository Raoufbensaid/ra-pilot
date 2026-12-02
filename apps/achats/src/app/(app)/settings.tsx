import {
  centsToInput,
  EmptyState,
  ErrorNotice,
  Page,
  PageHeader,
  parseEuros,
  Section,
  useOrg,
} from "@ra/kit";
import { Button, Card, Field, Notice, space } from "@ra/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useSaveBudget, useSaveSettings, useStats } from "@/features/api";
import { language } from "@/i18n";

/** Budgets d'achat par catégorie et seuil de validation admin (admins). */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const { can } = useOrg();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const stats = useStats(Number(year) || new Date().getFullYear(), can("admin"));
  const saveBudget = useSaveBudget();
  const saveSettings = useSaveSettings();
  const [threshold, setThreshold] = useState("");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (stats.data) setThreshold(centsToInput(stats.data.threshold_cents, language));
  }, [stats.data]);
  if (!can("admin")) {
    return (
      <Page narrow>
        <PageHeader title={t("settings.title")} />
        <EmptyState title={t("kit.needRole", { role: t("kit.roleAdmin") })} />
      </Page>
    );
  }
  return (
    <Page narrow>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      <Card>
        <Field
          label={t("settings.threshold")}
          value={threshold}
          onChangeText={setThreshold}
          keyboardType="decimal-pad"
        />
        <Button
          variant="secondary"
          label={t("kit.save")}
          loading={saveSettings.isPending}
          onPress={() => {
            const v = parseEuros(threshold);
            if (v === null) return setError(t("kit.invalidAmount"));
            setError(null);
            saveSettings.mutate(v, { onSuccess: () => setMsg(t("kit.saved")) });
          }}
        />
      </Card>
      <Section title={t("dashboard.budgets")}>
        <Card>
          {(stats.data?.budgets ?? []).map((b) => (
            <Field
              key={b.category}
              label={b.category}
              value={centsToInput(b.budget_cents, language)}
              editable={false}
            />
          ))}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            <View style={{ width: 100 }}>
              <Field
                label={t("settings.year")}
                value={year}
                onChangeText={setYear}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flexGrow: 1, flexBasis: 160 }}>
              <Field
                label={t("settings.category")}
                value={category}
                onChangeText={setCategory}
                maxLength={80}
              />
            </View>
            <View style={{ flexGrow: 1, flexBasis: 140 }}>
              <Field
                label={t("settings.amount")}
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
              />
            </View>
          </View>
          <Button
            variant="secondary"
            label={t("settings.addBudget")}
            loading={saveBudget.isPending}
            onPress={() => {
              const v = parseEuros(amount);
              if (!category.trim() || v === null || !(Number(year) >= 2000))
                return setError(t("kit.invalidAmount"));
              setError(null);
              saveBudget.mutate(
                { year: Number(year), category, amount: v },
                {
                  onSuccess: () => {
                    setMsg(t("kit.saved"));
                    setCategory("");
                    setAmount("");
                  },
                },
              );
            }}
          />
        </Card>
      </Section>
      {error ? <Notice tone="error" text={error} /> : null}
      {msg ? <Notice text={msg} /> : null}
      <ErrorNotice error={stats.error ?? saveBudget.error ?? saveSettings.error} appKey="achats" />
    </Page>
  );
}
