/** Contacts : recherche, filtre par statut, liste. */
import { CONTACT_STATUSES, type ContactStatus } from "@ra/crm-core";
import { Button, Card, Field, Notice, Text, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { ChevronRight, Plus } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useContacts } from "@/features/api";
import { Chips, Heading, listStyles, Pill, Screen, statusColors } from "@/features/ui";

export default function ContactsScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const l = listStyles(c);
  const contacts = useContacts();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ContactStatus | "">("");
  const q = query.trim().toLowerCase();
  const list = (contacts.data ?? []).filter(
    (ct) =>
      (status === "" || ct.status === status) &&
      (q === "" || `${ct.name} ${ct.company} ${ct.email}`.toLowerCase().includes(q)),
  );

  return (
    <Screen>
      <Heading kicker={t("contacts.kicker")} title={t("contacts.title")} />
      <Button
        label={t("contacts.new")}
        icon={<Plus size={18} color={c.onPrimary} strokeWidth={1.75} />}
        onPress={() => router.push("/contact/edit")}
      />
      <Field
        label=""
        value={query}
        onChangeText={setQuery}
        placeholder={t("contacts.search")}
        autoCapitalize="none"
      />
      <Chips
        value={status}
        onChange={setStatus}
        options={[
          { value: "", label: t("contacts.all") },
          ...CONTACT_STATUSES.map((v) => ({ value: v, label: t(`status.${v}`) })),
        ]}
      />

      {contacts.isPending ? <ActivityIndicator color={c.accent} /> : null}
      {contacts.isError ? <Notice tone="error" text={t("today.loadError")} /> : null}
      {contacts.isSuccess && (contacts.data ?? []).length === 0 ? (
        <Text style={l.muted}>{t("contacts.empty")}</Text>
      ) : null}
      {contacts.isSuccess && (contacts.data ?? []).length > 0 && list.length === 0 ? (
        <Text style={l.muted}>{t("contacts.noMatch")}</Text>
      ) : null}

      {list.length > 0 ? (
        <Card style={l.list}>
          {list.map((ct, i) => (
            <Pressable
              key={ct.id}
              accessibilityRole="link"
              onPress={() => router.push(`/contact/${ct.id}`)}
              style={({ pressed }) => [l.row, i > 0 && l.divider, pressed && { opacity: 0.6 }]}
            >
              <View style={l.flex}>
                <Text style={l.name}>{ct.name}</Text>
                {ct.company || ct.email ? (
                  <Text style={l.meta}>{[ct.company, ct.email].filter(Boolean).join(" · ")}</Text>
                ) : null}
              </View>
              <Pill label={t(`status.${ct.status}`)} colors={statusColors(c, ct.status)} />
              <ChevronRight size={18} color={c.textFaint} strokeWidth={1.75} />
            </Pressable>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
