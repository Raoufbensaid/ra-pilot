/**
 * Choix de l'unité d'une ligne dans une liste (h, jour, pce…), au lieu d'une
 * saisie libre. Une ancienne unité saisie à la main reste proposée.
 */
import { UNITS, unitLabel } from "@ra/devis-core";
import { type Palette, radius, shadow, space, Text, textStyles, useTheme } from "@ra/ui";
import { Check, ChevronDown } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { language } from "@/i18n";

export function UnitSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (code: string) => void;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  const [open, setOpen] = useState(false);

  const options = [
    { code: "", label: t("editor.noUnit") },
    ...(value && !UNITS.some((u) => u.code === value) ? [{ code: value, label: value }] : []),
    ...UNITS.map((u) => ({ code: u.code, label: u[language] })),
  ];
  const pick = (code: string) => {
    onChange(code);
    setOpen(false);
  };

  return (
    <View style={s.field}>
      <Text style={[textStyles.kicker, { color: c.textSecondary }]}>{t("editor.unit")}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t("editor.unit")} : ${value ? unitLabel(value, language) : t("editor.noUnit")}`}
        onPress={() => setOpen(true)}
        style={s.box}
      >
        <Text style={[s.value, !value && { color: c.textMuted }]} numberOfLines={1}>
          {value || t("editor.chooseUnit")}
        </Text>
        <ChevronDown size={16} color={c.textSecondary} strokeWidth={1.75} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={s.sheet} onPress={() => {}}>
            <Text style={s.title}>{t("editor.unit")}</Text>
            <ScrollView style={s.list}>
              {options.map((o) => {
                const on = o.code === value;
                return (
                  <Pressable
                    key={o.code || "none"}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => pick(o.code)}
                    style={[s.row, on && { backgroundColor: c.accentSoft }]}
                  >
                    <Text style={[s.rowText, on && { color: c.onAccentSoft }]}>{o.label}</Text>
                    {on ? <Check size={16} color={c.onAccentSoft} strokeWidth={2} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    field: { gap: space.xs },
    box: {
      minHeight: 50,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: space.sm,
      backgroundColor: c.surface,
      borderColor: c.border,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: space.lg,
    },
    value: { ...textStyles.body, color: c.text, flexShrink: 1 },
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(22, 25, 34, 0.35)",
      alignItems: "center",
      justifyContent: "center",
      padding: space.lg,
    },
    sheet: {
      width: "100%",
      maxWidth: 380,
      maxHeight: "80%",
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      padding: space.md,
      gap: space.sm,
      boxShadow: shadow.block,
    },
    title: { ...textStyles.label, color: c.text, paddingHorizontal: space.sm },
    list: { flexGrow: 0 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: space.md,
      paddingVertical: space.md,
      borderRadius: radius.md,
    },
    rowText: { ...textStyles.body, color: c.text },
  });
