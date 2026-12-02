/** Choix d'une date : raccourcis en pastilles et calendrier pour le reste. */
import { DatePicker, type Palette, radius, space, Text, textStyles, useTheme } from "@ra/ui";
import { CalendarDays } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { language } from "@/i18n";
import { formatDate } from "@/lib/format";

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function DateField({
  label,
  value,
  onChange,
  shortcuts,
  emptyLabel,
  chooseLabel,
  cancelLabel,
  fallback,
}: {
  label: string;
  value: string | null;
  onChange: (iso: string | null) => void;
  shortcuts: { label: string; value: string | null }[];
  /** Texte affiché sans date. */
  emptyLabel: string;
  chooseLabel: string;
  cancelLabel: string;
  /** Date proposée par le calendrier quand aucune n'est choisie. */
  fallback: string;
}) {
  const c = useTheme();
  const s = styles(c);
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.chips}>
        {shortcuts.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.label}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(o.value)}
              style={[s.chip, on && { backgroundColor: c.accentSoft, borderColor: c.accentEdge }]}
            >
              <Text style={[s.chipText, on && { color: c.onAccentSoft }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} : ${value ? formatDate(value, language) : emptyLabel}`}
        onPress={() => setOpen(true)}
        style={s.box}
      >
        <Text style={[s.value, !value && { color: c.textMuted }]}>
          {value ? formatDate(value, language) : emptyLabel}
        </Text>
        <CalendarDays size={18} color={c.textSecondary} strokeWidth={1.75} />
      </Pressable>
      <DatePicker
        value={value ?? fallback}
        open={open}
        onChange={(iso) => onChange(iso)}
        onClose={() => setOpen(false)}
        labels={{ choose: chooseLabel, cancel: cancelLabel }}
      />
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    label: { ...textStyles.kicker, color: c.textSecondary },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
    chip: {
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: c.edge,
      backgroundColor: c.surface,
    },
    chipText: { ...textStyles.body, fontSize: 14, lineHeight: 18, color: c.text },
    box: {
      minHeight: 50,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: c.surface,
      borderColor: c.border,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: space.lg,
    },
    value: { ...textStyles.body, color: c.text },
  });
