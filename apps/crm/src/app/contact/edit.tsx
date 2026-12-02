/** Créer ou modifier un contact. */
import { CONTACT_STATUSES, type ContactStatus, validateContact } from "@ra/crm-core";
import { Button, Card, Field, Notice } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type ContactInput, useContacts, useSaveContact } from "@/features/api";
import { Chips, Heading, Screen } from "@/features/ui";

const EMPTY: ContactInput = {
  name: "",
  company: "",
  email: "",
  phone: "",
  address: "",
  notes: "",
  status: "prospect",
};

export default function ContactEditor() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const contacts = useContacts();
  const save = useSaveContact();
  const [form, setForm] = useState<ContactInput>(EMPTY);
  const [errors, setErrors] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    if (!id || loaded) return;
    const found = contacts.data?.find((ct) => ct.id === id);
    if (found) {
      setForm(found);
      setLoaded(true);
    }
  }, [id, loaded, contacts.data]);

  const set =
    <K extends keyof ContactInput>(key: K) =>
    (value: ContactInput[K]) => {
      setErrors([]);
      setForm((f) => ({ ...f, [key]: value }));
    };

  const submit = () => {
    const found = validateContact(form).map((e) => `contactForm.errors.${e}`);
    setErrors(found);
    if (found.length > 0) return;
    save.mutate(
      { ...form, id },
      {
        onSuccess: (savedId) => router.replace(`/contact/${savedId}`),
        onError: () => setErrors(["contactForm.errors.save"]),
      },
    );
  };

  return (
    <Screen>
      <Heading
        kicker={t("tabs.contacts")}
        title={id ? t("contactForm.editTitle") : t("contactForm.newTitle")}
      />
      <Card>
        <Field
          label={t("contactForm.name")}
          value={form.name}
          onChangeText={set("name")}
          placeholder={t("contactForm.namePlaceholder")}
        />
        <Field
          label={t("contactForm.company")}
          value={form.company}
          onChangeText={set("company")}
        />
        <Field
          label={t("contactForm.email")}
          value={form.email}
          onChangeText={set("email")}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Field
          label={t("contactForm.phone")}
          value={form.phone}
          onChangeText={set("phone")}
          keyboardType="phone-pad"
        />
        <Field
          label={t("contactForm.address")}
          value={form.address}
          onChangeText={set("address")}
          multiline
        />
        <Chips<ContactStatus>
          label={t("contactForm.status")}
          value={form.status}
          onChange={set("status")}
          options={CONTACT_STATUSES.map((v) => ({ value: v, label: t(`status.${v}`) }))}
        />
        <Field
          label={t("contactForm.notes")}
          value={form.notes}
          onChangeText={set("notes")}
          multiline
        />
      </Card>
      {errors.map((e) => (
        <Notice key={e} tone="error" text={t(e)} />
      ))}
      <Button label={t("contactForm.save")} loading={save.isPending} onPress={submit} />
      <Button variant="ghost" label={t("contactForm.cancel")} onPress={() => router.back()} />
    </Screen>
  );
}
