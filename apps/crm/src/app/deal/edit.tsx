/** Créer ou modifier une affaire : titre, montant, contact, étape, date prévue. */
import { STAGES, type Stage, validateDeal } from "@ra/crm-core";
import { Button, Card, confirm, Field, Notice, Text, textStyles, useTheme } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useContacts, useDeals, useDeleteDeal, useSaveDeal } from "@/features/api";
import { addDays, DateField } from "@/features/date-field";
import { Chips, Heading, Screen } from "@/features/ui";
import { language } from "@/i18n";
import { centsToInput, parseEuros, todayIso } from "@/lib/format";

export default function DealEditor() {
  const { t } = useTranslation();
  const c = useTheme();
  const { id, contact } = useLocalSearchParams<{ id?: string; contact?: string }>();
  const deals = useDeals();
  const contacts = useContacts();
  const save = useSaveDeal();
  const remove = useDeleteDeal();
  const today = todayIso();
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [stage, setStage] = useState<Stage>("new");
  const [contactId, setContactId] = useState<string>(contact ?? "");
  const [expectedOn, setExpectedOn] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    if (!id || loaded) return;
    const found = deals.data?.find((d) => d.id === id);
    if (found) {
      setTitle(found.title);
      setAmount(centsToInput(found.amountCents, language));
      setStage(found.stage);
      setContactId(found.contactId ?? "");
      setExpectedOn(found.expectedOn);
      setLoaded(true);
    }
  }, [id, loaded, deals.data]);

  const submit = () => {
    const cents = amount.trim() === "" ? 0 : (parseEuros(amount) ?? -1);
    const found = validateDeal({ title, amountCents: cents, stage }).map(
      (e) => `dealForm.errors.${e}`,
    );
    setErrors(found);
    if (found.length > 0) return;
    save.mutate(
      {
        id,
        contactId: contactId || null,
        title: title.trim(),
        amountCents: cents,
        stage,
        expectedOn,
      },
      {
        onSuccess: () => router.back(),
        onError: () => setErrors(["dealForm.errors.save"]),
      },
    );
  };

  return (
    <Screen>
      <Heading
        kicker={t("tabs.deals")}
        title={id ? t("dealForm.editTitle") : t("dealForm.newTitle")}
      />
      <Card>
        <Field
          label={t("dealForm.title")}
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            setErrors([]);
          }}
          placeholder={t("dealForm.titlePlaceholder")}
        />
        <Field
          label={t("dealForm.amount")}
          value={amount}
          onChangeText={(v) => {
            setAmount(v);
            setErrors([]);
          }}
          keyboardType="decimal-pad"
          placeholder="0,00"
        />
        <Chips
          label={t("dealForm.stage")}
          value={stage}
          onChange={setStage}
          options={STAGES.map((v) => ({ value: v, label: t(`stage.${v}`) }))}
        />
        {stage === "won" ? (
          <Text style={[textStyles.meta, { color: c.textSecondary }]}>{t("dealForm.wonHint")}</Text>
        ) : null}
        <Chips
          label={t("dealForm.contact")}
          value={contactId}
          onChange={setContactId}
          options={[
            { value: "", label: t("dealForm.noContact") },
            ...(contacts.data ?? []).map((ct) => ({ value: ct.id, label: ct.name })),
          ]}
        />
        <DateField
          label={t("dealForm.expected")}
          value={expectedOn}
          onChange={setExpectedOn}
          fallback={addDays(today, 30)}
          emptyLabel={t("dealForm.chooseDate")}
          chooseLabel={t("dealForm.save")}
          cancelLabel={t("dealForm.cancel")}
          shortcuts={[{ label: t("dealForm.noDate"), value: null }]}
        />
      </Card>
      {errors.map((e) => (
        <Notice key={e} tone="error" text={t(e)} />
      ))}
      <Button label={t("dealForm.save")} loading={save.isPending} onPress={submit} />
      {id ? (
        <Button
          variant="danger"
          label={t("dealForm.delete")}
          onPress={() =>
            confirm(t("dealForm.deleteConfirm"), t("dealForm.delete"), t("dealForm.cancel"), () =>
              remove.mutate(id, { onSuccess: () => router.back() }),
            )
          }
        />
      ) : null}
      <Button variant="ghost" label={t("dealForm.cancel")} onPress={() => router.back()} />
    </Screen>
  );
}
