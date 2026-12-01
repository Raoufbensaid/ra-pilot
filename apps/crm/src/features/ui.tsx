/** Petits éléments communs aux écrans de Ra CRM. */
import type { ContactStatus, Stage } from "@ra/crm-core";
import { type Palette, radius, shadow, space, Text, TONES, textStyles, useTheme } from "@ra/ui";
import { router } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** Page défilante, centrée, sur fond porcelaine. */
export function Screen({ children }: { children: ReactNode }) {
  const c = useTheme();
  const s = styles(c);
  return (
    <SafeAreaView style={s.safe} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.column}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Surtitre et titre d'un écran. */
export function Heading({ kicker, title }: { kicker: string; title: string }) {
  const c = useTheme();
  const s = styles(c);
  return (
    <View>
      <Text style={s.kicker}>{kicker}</Text>
      <Text style={s.title} accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

/** Lien de retour en haut d'un écran de détail. */
export function BackLink({ label, href }: { label: string; href: string }) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => (router.canGoBack() ? router.back() : router.replace(href as never))}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}
    >
      <ArrowLeft size={18} color={c.textSecondary} strokeWidth={1.75} />
      <Text style={[textStyles.body, { color: c.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}

type PillColors = { bg: string; ink: string };

export function statusColors(c: Palette, status: ContactStatus): PillColors {
  if (status === "client") return { bg: c.okBg, ink: c.okInk };
  if (status === "prospect") return { bg: TONES.clay.face, ink: TONES.clay.ink };
  return { bg: c.background, ink: c.textFaint };
}

export function stageColors(c: Palette, stage: Stage): PillColors {
  if (stage === "won") return { bg: c.okBg, ink: c.okInk };
  if (stage === "lost") return { bg: c.background, ink: c.textFaint };
  if (stage === "negotiation") return { bg: TONES.honey.face, ink: TONES.honey.ink };
  if (stage === "proposal") return { bg: TONES.peri.face, ink: TONES.peri.ink };
  return { bg: TONES.clay.face, ink: TONES.clay.ink };
}

/** Pastille écrite en toutes lettres (statut, étape). */
export function Pill({ label, colors }: { label: string; colors: PillColors }) {
  return (
    <Text
      style={[
        textStyles.meta,
        {
          fontSize: 12,
          color: colors.ink,
          backgroundColor: colors.bg,
          paddingHorizontal: 9,
          paddingVertical: 3,
          borderRadius: radius.pill,
          overflow: "hidden",
          alignSelf: "flex-start",
        },
      ]}
    >
      {label}
    </Text>
  );
}

/** Choix unique parmi quelques options, en pastilles. */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}) {
  const c = useTheme();
  const s = styles(c);
  return (
    <View style={{ gap: space.xs }}>
      {label ? <Text style={s.fieldLabel}>{label}</Text> : null}
      <View style={s.chips} accessibilityRole="radiogroup">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value || "none"}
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
    </View>
  );
}

/** Chiffre clé : libellé, valeur, précision. */
export function Tile({ label, value, meta }: { label: string; value: string; meta?: string }) {
  const c = useTheme();
  const s = styles(c);
  return (
    <View style={s.tile}>
      <Text style={s.tileLabel}>{label}</Text>
      <Text style={s.tileValue}>{value}</Text>
      {meta ? <Text style={s.meta}>{meta}</Text> : null}
    </View>
  );
}

/** Titre de section avec un bouton d'ajout facultatif. */
export function Section({ title, action }: { title: string; action?: ReactNode }) {
  const c = useTheme();
  const s = styles(c);
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      {action}
    </View>
  );
}

export const styles = (c: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    scroll: { flexGrow: 1, padding: space.lg, paddingBottom: space.xl * 2 },
    column: { width: "100%", maxWidth: 640, alignSelf: "center", gap: space.lg },
    kicker: { ...textStyles.kicker, color: c.accent },
    title: { ...textStyles.title, color: c.text, marginTop: space.xs },
    fieldLabel: { ...textStyles.kicker, color: c.textSecondary },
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
    tile: {
      flexGrow: 1,
      flexBasis: 150,
      backgroundColor: c.surface,
      borderRadius: radius.md,
      padding: space.md,
      gap: 4,
      boxShadow: shadow.blockLow,
    },
    tileLabel: { ...textStyles.meta, color: c.textSecondary },
    tileValue: { ...textStyles.h3, fontSize: 24, color: c.text, fontVariant: ["tabular-nums"] },
    meta: { ...textStyles.meta, color: c.textFaint },
    section: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    sectionTitle: { ...textStyles.label, color: c.text },
  });

/** Styles des listes : lignes séparées par un filet. */
export const listStyles = (c: Palette) =>
  StyleSheet.create({
    list: { paddingVertical: space.xs, gap: 0 },
    row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.edge },
    flex: { flex: 1, gap: 2 },
    name: { ...textStyles.label, color: c.text },
    meta: { ...textStyles.meta, color: c.textFaint },
    body: { ...textStyles.body, color: c.text },
    muted: { ...textStyles.body, color: c.textMuted },
    amount: { ...textStyles.body, color: c.text, fontVariant: ["tabular-nums"] },
    right: { alignItems: "flex-end", gap: 4 },
  });
