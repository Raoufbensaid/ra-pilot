/** Affaires : le pipeline, étape par étape, avec le total de chaque étape. */
import { pipeline, STAGES } from "@ra/crm-core";
import { Button, Card, Notice, Text, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { ChevronRight, Plus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useContacts, useDeals } from "@/features/api";
import { Heading, listStyles, Pill, Screen, Section, stageColors } from "@/features/ui";
import { language } from "@/i18n";
import { formatCents, formatDate } from "@/lib/format";

export default function DealsScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const l = listStyles(c);
  const deals = useDeals();
  const contacts = useContacts();
  const names = new Map((contacts.data ?? []).map((ct) => [ct.id, ct.name]));
  const all = deals.data ?? [];
  const p = pipeline(all);

  return (
    <Screen>
      <Heading kicker={t("deals.kicker")} title={t("deals.title")} />
      <Button
        label={t("deals.new")}
        icon={<Plus size={18} color={c.onPrimary} strokeWidth={1.75} />}
        onPress={() => router.push("/deal/edit")}
      />
      {deals.isPending ? <ActivityIndicator color={c.accent} /> : null}
      {deals.isError ? <Notice tone="error" text={t("today.loadError")} /> : null}
      {deals.isSuccess && all.length === 0 ? <Text style={l.muted}>{t("deals.empty")}</Text> : null}

      {all.length > 0
        ? STAGES.map((stage) => {
            const items = all.filter((d) => d.stage === stage);
            return (
              <View key={stage} style={{ gap: 8 }}>
                <Section
                  title={`${t(`stage.${stage}`)} · ${p.byStage[stage].count}`}
                  action={
                    <Text style={l.amount}>{formatCents(p.byStage[stage].cents, language)}</Text>
                  }
                />
                {items.length === 0 ? (
                  <Text style={l.meta}>{t("deals.stageEmpty")}</Text>
                ) : (
                  <Card style={l.list}>
                    {items.map((d, i) => (
                      <Pressable
                        key={d.id}
                        accessibilityRole="link"
                        onPress={() =>
                          router.push({ pathname: "/deal/edit", params: { id: d.id } })
                        }
                        style={({ pressed }) => [
                          l.row,
                          i > 0 && l.divider,
                          pressed && { opacity: 0.6 },
                        ]}
                      >
                        <View style={l.flex}>
                          <Text style={l.name}>{d.title}</Text>
                          <Text style={l.meta}>
                            {(d.contactId ? names.get(d.contactId) : null) ?? t("deals.noContact")}
                            {d.expectedOn ? ` · ${formatDate(d.expectedOn, language)}` : ""}
                          </Text>
                        </View>
                        <View style={l.right}>
                          <Text style={l.amount}>{formatCents(d.amountCents, language)}</Text>
                          <Pill label={t(`stage.${d.stage}`)} colors={stageColors(c, d.stage)} />
                        </View>
                        <ChevronRight size={18} color={c.textFaint} strokeWidth={1.75} />
                      </Pressable>
                    ))}
                  </Card>
                )}
              </View>
            );
          })
        : null}
    </Screen>
  );
}
