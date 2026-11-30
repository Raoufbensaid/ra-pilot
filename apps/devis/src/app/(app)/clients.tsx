/** Carnet de clients de Ra Devis. */
import { Button, Card, confirm, type Palette, space, Text, textStyles, useTheme } from "@ra/ui";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { type Client, useArchiveClient, useClients } from "@/features/api";
import { ClientForm } from "@/features/client-form";
import { Heading, Screen } from "@/features/ui";

export default function ClientsScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const clients = useClients();
  const archive = useArchiveClient();
  const [editing, setEditing] = useState<Client | "new" | null>(null);

  const remove = (client: Client) =>
    confirm(
      t("clients.archiveConfirm", { name: client.name }),
      t("clients.archive"),
      t("clients.cancel"),
      () => archive.mutate(client.id, { onSuccess: () => setEditing(null) }),
    );

  return (
    <Screen>
      <Heading kicker={t("clients.kicker")} title={t("clients.title")} />

      {editing === "new" ? (
        <Card>
          <ClientForm onDone={() => setEditing(null)} onCancel={() => setEditing(null)} />
        </Card>
      ) : (
        <Button
          label={t("clients.add")}
          icon={<Plus size={18} color={c.onPrimary} strokeWidth={1.75} />}
          onPress={() => setEditing("new")}
        />
      )}

      {clients.isPending ? <ActivityIndicator color={c.accent} /> : null}
      {clients.isSuccess && clients.data.length === 0 && editing !== "new" ? (
        <Text style={s.muted}>{t("clients.empty")}</Text>
      ) : null}

      {(clients.data ?? []).map((client) =>
        editing !== "new" && editing?.id === client.id ? (
          <Card key={client.id}>
            <ClientForm
              initial={client}
              onDone={() => setEditing(null)}
              onCancel={() => setEditing(null)}
            />
            <Button variant="danger" label={t("clients.archive")} onPress={() => remove(client)} />
          </Card>
        ) : (
          <Pressable
            key={client.id}
            accessibilityRole="button"
            onPress={() => setEditing(client)}
            style={({ pressed }) => [pressed && { opacity: 0.7 }]}
          >
            <Card>
              <View style={{ gap: 2 }}>
                <Text style={s.name}>{client.name}</Text>
                {[client.company, client.email, client.phone].filter(Boolean).length > 0 ? (
                  <Text style={s.meta}>
                    {[client.company, client.email, client.phone].filter(Boolean).join(" · ")}
                  </Text>
                ) : null}
              </View>
            </Card>
          </Pressable>
        ),
      )}
    </Screen>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    muted: { ...textStyles.body, color: c.textMuted },
    name: { ...textStyles.label, color: c.text },
    meta: { ...textStyles.meta, color: c.textFaint, marginTop: space.xs / 2 },
  });
