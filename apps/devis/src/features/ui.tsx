/** Petits éléments communs aux écrans de Ra Devis. */
import type { QuoteState } from "@ra/devis-core";
import { type Palette, radius, space, Text, TONES, textStyles, useTheme } from "@ra/ui";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** Page défilante, centrée, sur fond porcelaine. */
export function Screen({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const c = useTheme();
  const s = styles(c);
  return (
    <SafeAreaView style={s.safe} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={[s.column, wide && { maxWidth: 820 }]}>{children}</View>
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

const STATE_COLORS = (c: Palette): Record<QuoteState, { bg: string; ink: string }> => ({
  draft: { bg: c.background, ink: c.textSecondary },
  sent: { bg: TONES.honey.face, ink: TONES.honey.ink },
  accepted: { bg: c.okBg, ink: c.okInk },
  refused: { bg: TONES.clay.face, ink: TONES.clay.ink },
  expired: { bg: c.background, ink: c.textFaint },
});

/** Pastille du statut d'un devis, toujours écrite en toutes lettres. */
export function StatePill({ state }: { state: QuoteState }) {
  const { t } = useTranslation();
  const c = useTheme();
  const colors = STATE_COLORS(c)[state];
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
      {t(`state.${state}`)}
    </Text>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    scroll: { flexGrow: 1, padding: space.lg, paddingBottom: space.xl * 2 },
    column: { width: "100%", maxWidth: 640, alignSelf: "center", gap: space.lg },
    kicker: { ...textStyles.kicker, color: c.accent },
    title: { ...textStyles.title, color: c.text, marginTop: space.xs },
  });
