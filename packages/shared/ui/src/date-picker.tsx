/**
 * Calendrier pour choisir une date (« AAAA-MM-JJ »), sur iPhone et Android.
 * Android ouvre sa fenêtre de calendrier ; iPhone affiche un calendrier dans
 * une feuille en bas de l'écran.
 */
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useEffect, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { Button } from "./components";
import { type Palette, radius, space } from "./palette";
import { useTheme } from "./theme";

/** Textes des boutons, traduits par l'app. */
export interface DatePickerLabels {
  choose: string;
  cancel: string;
}

function isoDate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function toDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1);
}

export function DatePicker({
  value,
  max,
  open,
  onChange,
  onClose,
  labels,
}: {
  value: string;
  /** Date la plus tardive possible (« AAAA-MM-JJ »). */
  max?: string;
  open: boolean;
  onChange: (iso: string) => void;
  onClose: () => void;
  labels: DatePickerLabels;
}) {
  const c = useTheme();
  const s = styles(c);
  const [draft, setDraft] = useState(() => toDate(value));
  // À chaque ouverture, le calendrier repart de la date affichée.
  useEffect(() => {
    if (open) setDraft(toDate(value));
  }, [open, value]);
  if (!open) return null;

  if (Platform.OS === "android") {
    return (
      <DateTimePicker
        value={toDate(value)}
        mode="date"
        maximumDate={max ? toDate(max) : undefined}
        onChange={(event: DateTimePickerEvent, date?: Date) => {
          onClose();
          if (event.type === "set" && date) onChange(isoDate(date));
        }}
      />
    );
  }

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel={labels.cancel} />
      <View style={s.sheet}>
        <DateTimePicker
          value={draft}
          mode="date"
          display="inline"
          maximumDate={max ? toDate(max) : undefined}
          onChange={(_event: DateTimePickerEvent, date?: Date) => date && setDraft(date)}
          accentColor={c.accent}
        />
        <Button
          label={labels.choose}
          onPress={() => {
            onChange(isoDate(draft));
            onClose();
          }}
        />
        <Button variant="ghost" label={labels.cancel} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
    sheet: {
      backgroundColor: c.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      padding: space.lg,
      paddingBottom: space.xxl,
      gap: space.sm,
    },
  });
