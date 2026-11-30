/** Ton entreprise : ce qui est imprimé sur chaque devis. */
import {
  Button,
  Card,
  Field,
  Notice,
  type Palette,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, Switch, View } from "react-native";
import { type Company, EMPTY_COMPANY, useCompany, useSaveCompany } from "@/features/api";
import { Heading, Screen } from "@/features/ui";
import { openPilot } from "@/lib/open-pilot";
import { supabase } from "@/lib/supabase";

export default function CompanyScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const company = useCompany();
  const save = useSaveCompany();
  const [form, setForm] = useState<Company>(EMPTY_COMPANY);
  const [validity, setValidity] = useState("30");
  const [message, setMessage] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (company.data) {
      setForm(company.data);
      setValidity(String(company.data.validityDays));
    }
  }, [company.data]);

  const set =
    <K extends keyof Company>(key: K) =>
    (value: Company[K]) => {
      setMessage(null);
      setForm((f) => ({ ...f, [key]: value }));
    };

  const submit = () => {
    const days = Number(validity);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      setMessage({ tone: "error", text: t("company.saveError") });
      return;
    }
    save.mutate(
      { ...form, validityDays: days },
      {
        onSuccess: () => setMessage({ tone: "info", text: t("company.saved") }),
        onError: () => setMessage({ tone: "error", text: t("company.saveError") }),
      },
    );
  };

  return (
    <Screen>
      <Heading kicker={t("company.kicker")} title={t("company.title")} />
      <Text style={s.muted}>{t("company.hint")}</Text>
      {company.isPending ? <ActivityIndicator color={c.accent} /> : null}
      <Card>
        <Field label={t("company.name")} value={form.name} onChangeText={set("name")} />
        <Field
          label={t("company.address")}
          value={form.address}
          onChangeText={set("address")}
          multiline
        />
        <Field label={t("company.siret")} value={form.siret} onChangeText={set("siret")} />
        <Field
          label={t("company.email")}
          value={form.email}
          onChangeText={set("email")}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Field
          label={t("company.phone")}
          value={form.phone}
          onChangeText={set("phone")}
          keyboardType="phone-pad"
        />
        <View style={s.switchRow}>
          <Text style={s.label}>{t("company.vatApplicable")}</Text>
          <Switch
            value={form.vatApplicable}
            onValueChange={set("vatApplicable")}
            accessibilityLabel={t("company.vatApplicable")}
            trackColor={{ true: c.accentEdge, false: c.edge }}
            thumbColor={c.surface}
          />
        </View>
        <Text style={s.meta}>{form.vatApplicable ? t("company.vatOn") : t("company.vatOff")}</Text>
        {form.vatApplicable ? (
          <Field
            label={t("company.vatNumber")}
            value={form.vatNumber}
            onChangeText={set("vatNumber")}
          />
        ) : null}
        <Field
          label={t("company.paymentTerms")}
          value={form.paymentTerms}
          onChangeText={set("paymentTerms")}
          placeholder={t("company.paymentPlaceholder")}
          multiline
        />
        <Field
          label={t("company.validity")}
          value={validity}
          onChangeText={(v) => {
            setMessage(null);
            setValidity(v);
          }}
          keyboardType="number-pad"
        />
        {message ? <Notice tone={message.tone} text={message.text} /> : null}
        <Button label={t("company.save")} loading={save.isPending} onPress={submit} />
      </Card>
      <Button variant="secondary" label={t("company.back")} onPress={() => void openPilot()} />
      <Button
        variant="ghost"
        label={t("company.signOut")}
        onPress={() => void supabase.auth.signOut()}
      />
    </Screen>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    muted: { ...textStyles.body, color: c.textMuted },
    label: { ...textStyles.label, color: c.text },
    meta: { ...textStyles.meta, color: c.textSecondary, fontVariant: undefined },
    switchRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: space.md,
    },
  });
