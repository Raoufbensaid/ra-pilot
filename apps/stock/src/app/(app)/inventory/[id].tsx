import {
  ErrorNotice,
  ListCard,
  ListRow,
  Loading,
  matches,
  Page,
  PageHeader,
  SearchBox,
  useOrg,
} from "@ra/kit";
import { Button, confirm, Notice, Text, TextInput, textStyles, useTheme } from "@ra/ui";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useCloseInventory, useCountLine, useInventory } from "@/features/api";
import { language } from "@/i18n";

/** Comptage d'un inventaire, ligne par ligne, puis clôture. */
export default function InventoryScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const { can } = useOrg();
  const { id } = useLocalSearchParams<{ id: string }>();
  const inv = useInventory(String(id));
  const count = useCountLine();
  const close = useCloseInventory();
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [done, setDone] = useState<number | null>(null);
  const v = inv.data;
  const open = v?.status === "open" && can("manager");
  const lines = (v?.lines ?? []).filter((l) => !query || matches(`${l.sku} ${l.name}`, query));
  const fmt = (n: number) => Number(n).toLocaleString(language, { maximumFractionDigits: 3 });

  return (
    <Page narrow>
      <Button
        variant="ghost"
        label={t("inventory.back")}
        onPress={() => router.navigate("/inventory" as never)}
      />
      <PageHeader
        title={t("inventory.title")}
        subtitle={v ? t(`inventory.${v.status}`) : undefined}
      />
      {inv.isLoading ? <Loading /> : null}
      <ErrorNotice error={inv.error ?? count.error ?? close.error} appKey="stock" />
      {done !== null ? <Notice text={t("inventory.closed_msg", { count: done })} /> : null}
      <SearchBox value={query} onChange={setQuery} />
      <ListCard>
        {lines.map((l) => {
          const counted = drafts[l.product_id] ?? (l.counted === null ? "" : String(l.counted));
          const gap = l.counted === null ? null : l.counted - l.expected;
          return (
            <ListRow
              key={l.product_id}
              title={`${l.sku} · ${l.name}`}
              meta={`${t("inventory.expected")} ${fmt(l.expected)} ${l.unit}${gap !== null && gap !== 0 ? ` · ${t("inventory.gap")} ${gap > 0 ? "+" : ""}${fmt(gap)}` : ""}`}
              right={
                open ? (
                  <View style={{ width: 90 }}>
                    <TextInput
                      value={counted}
                      keyboardType="decimal-pad"
                      accessibilityLabel={`${t("inventory.counted")} ${l.name}`}
                      onChangeText={(x) => setDrafts((d) => ({ ...d, [l.product_id]: x }))}
                      onBlur={() => {
                        const raw = drafts[l.product_id];
                        if (raw === undefined) return;
                        const n = raw.trim() === "" ? null : Number(raw.replace(",", "."));
                        if (n === null || n >= 0)
                          count.mutate({
                            inventory: String(id),
                            product: l.product_id,
                            counted: n,
                          });
                      }}
                      style={[
                        textStyles.body,
                        {
                          color: c.text,
                          borderWidth: 1,
                          borderColor: c.edge,
                          borderRadius: 8,
                          padding: 8,
                          textAlign: "right",
                        },
                      ]}
                    />
                  </View>
                ) : (
                  <Text style={[textStyles.label, { color: c.text }]}>
                    {l.counted === null ? "—" : fmt(l.counted)}
                  </Text>
                )
              }
            />
          );
        })}
      </ListCard>
      {open ? (
        <Button
          label={t("inventory.close")}
          loading={close.isPending}
          onPress={() =>
            confirm(t("inventory.close"), t("kit.confirm"), t("kit.cancel"), () =>
              close.mutate(String(id), { onSuccess: setDone }),
            )
          }
        />
      ) : null}
    </Page>
  );
}
