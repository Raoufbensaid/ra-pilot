/** Formulaire d'un client (création ou modification), réutilisé dans l'éditeur. */
import { Button, Field, Notice, space } from "@ra/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { type Client, useSaveClient } from "./api";

export function ClientForm({
  initial,
  onDone,
  onCancel,
}: {
  initial?: Client;
  onDone: (id: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveClient();
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    company: initial?.company ?? "",
    email: initial?.email ?? "",
    phone: initial?.phone ?? "",
    address: initial?.address ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = () => {
    if (form.name.trim() === "") {
      setError(t("clients.nameRequired"));
      return;
    }
    setError(null);
    save.mutate(
      { ...form, ...(initial ? { id: initial.id } : {}) },
      { onSuccess: onDone, onError: () => setError(t("clients.saveError")) },
    );
  };

  return (
    <View style={{ gap: space.md }}>
      <Field
        label={t("clients.name")}
        value={form.name}
        onChangeText={set("name")}
        placeholder={t("clients.namePlaceholder")}
        autoFocus={!initial}
      />
      <Field label={t("clients.company")} value={form.company} onChangeText={set("company")} />
      <Field
        label={t("clients.email")}
        value={form.email}
        onChangeText={set("email")}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      <Field
        label={t("clients.phone")}
        value={form.phone}
        onChangeText={set("phone")}
        keyboardType="phone-pad"
      />
      <Field
        label={t("clients.address")}
        value={form.address}
        onChangeText={set("address")}
        multiline
      />
      {error ? <Notice tone="error" text={error} /> : null}
      <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
        <View style={{ flexGrow: 1 }}>
          <Button label={t("clients.save")} loading={save.isPending} onPress={submit} />
        </View>
        <View style={{ flexGrow: 1 }}>
          <Button variant="ghost" label={t("clients.cancel")} onPress={onCancel} />
        </View>
      </View>
    </View>
  );
}
