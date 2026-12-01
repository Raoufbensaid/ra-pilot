/** Demandes de signature : chiffres du moment, puis chaque demande avec son statut. */
import { requestState } from "@ra/sign-core";
import { Button, Card, Notice, Text, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { ChevronRight, Plus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useRequests } from "@/features/api";
import { Heading, listStyles, Pill, Screen, stateColors, Tile } from "@/features/ui";
import { language } from "@/i18n";
import { formatDate, todayIso } from "@/lib/format";
import { openPilot } from "@/lib/open-pilot";
import { supabase } from "@/lib/supabase";

export default function RequestsScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const l = listStyles(c);
  const requests = useRequests();
  const today = todayIso();
  const list = requests.data ?? [];
  const waiting = list.filter((r) => requestState(r.status, r.expiresOn, today) === "sent");
  const month = today.slice(0, 7);
  const signedMonth = list.filter(
    (r) => r.status === "signed" && (r.signedAt ?? "").slice(0, 7) === month,
  );

  return (
    <Screen>
      <Heading kicker={t("list.kicker")} title={t("list.title")} />
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Tile label={t("list.waiting")} value={String(waiting.length)} />
        <Tile label={t("list.signedMonth")} value={String(signedMonth.length)} />
      </View>
      <Button
        label={t("list.new")}
        icon={<Plus size={18} color={c.onPrimary} strokeWidth={1.75} />}
        onPress={() => router.push("/request/new")}
      />

      {requests.isPending ? <ActivityIndicator color={c.accent} /> : null}
      {requests.isError ? <Notice tone="error" text={t("list.loadError")} /> : null}
      {requests.isSuccess && list.length === 0 ? (
        <Text style={l.muted}>{t("list.empty")}</Text>
      ) : null}

      {list.length > 0 ? (
        <Card style={l.list}>
          {list.map((r, i) => {
            const state = requestState(r.status, r.expiresOn, today);
            return (
              <Pressable
                key={r.id}
                accessibilityRole="link"
                onPress={() => router.push(`/request/${r.id}`)}
                style={({ pressed }) => [l.row, i > 0 && l.divider, pressed && { opacity: 0.6 }]}
              >
                <View style={l.flex}>
                  <Text style={l.name}>{r.title}</Text>
                  <Text style={l.meta}>
                    {t("list.to", { name: r.signerName })}
                    {state === "sent"
                      ? ` · ${t("list.until", { date: formatDate(r.expiresOn, language) })}`
                      : ""}
                  </Text>
                </View>
                <Pill label={t(`state.${state}`)} colors={stateColors(c, state)} />
                <ChevronRight size={18} color={c.textFaint} strokeWidth={1.75} />
              </Pressable>
            );
          })}
        </Card>
      ) : null}

      <Button variant="secondary" label={t("list.back")} onPress={() => void openPilot()} />
      <Button
        variant="ghost"
        label={t("list.signOut")}
        onPress={() => void supabase.auth.signOut()}
      />
    </Screen>
  );
}
