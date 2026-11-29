import type { ReactNode } from "react";
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { fontFamily, textStyles } from "./fonts";
import { radius, space, TONES, type Tone } from "./palette";
import { shadow, slab } from "./shadows";
import { useTheme } from "./theme";

/** Carte « touche » : blanche, ou de la couleur de l'app pour ce qu'on met en avant. */
export function Card({
  tone = "plain",
  children,
  style,
}: {
  tone?: "plain" | "accent";
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  return (
    <View
      style={[
        s.card,
        tone === "plain"
          ? { backgroundColor: c.surface, boxShadow: shadow.block }
          : { backgroundColor: c.accentSoft, boxShadow: slab(c.accentEdge, 6) },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Pastille de statut en pilule, avec son point : En ligne, En attente… */
export function StatusPill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "ok" | "warning" | "neutral";
}) {
  const c = useTheme();
  const colors =
    tone === "ok"
      ? { bg: c.okBg, ink: c.okInk, edge: c.okEdge, dot: c.okDot }
      : tone === "warning"
        ? { bg: c.warningSoft, ink: c.warning, edge: c.edge, dot: c.warning }
        : { bg: c.background, ink: c.textSecondary, edge: c.edge, dot: c.textMuted };
  return (
    <View
      style={[s.pill, { backgroundColor: colors.bg, boxShadow: `0 2px 0 -1px ${colors.edge}` }]}
    >
      <View style={[s.dot, { backgroundColor: colors.dot }]} />
      <Text style={[textStyles.meta, { color: colors.ink, fontSize: 12 }]}>{label}</Text>
    </View>
  );
}

/** Pastille-cube d'une famille de couleur (catégories). Toujours accompagnée d'un nom. */
export function ToneChip({ tone, size = 22 }: { tone: Tone; size?: number }) {
  const t = TONES[tone];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.xs,
        backgroundColor: t.face,
        boxShadow: `0 2px 0 -1px ${t.edge}`,
      }}
    />
  );
}

/** Surtitre d'une section, dans la couleur de l'app : « 01 · Novembre ». */
export function Kicker({ children }: { children: ReactNode }) {
  const c = useTheme();
  return <Text style={[textStyles.kicker, { color: c.accent }]}>{children}</Text>;
}

/** Grand chiffre en 300, avec une seconde ligne grise facultative. */
export function BigNumber({ value, rest }: { value: string; rest?: string }) {
  const c = useTheme();
  return (
    <View>
      <Text style={[textStyles.display, { color: c.text, fontVariant: ["tabular-nums"] }]}>
        {value}
      </Text>
      {rest ? <Text style={[textStyles.display, { color: c.textMuted }]}>{rest}</Text> : null}
    </View>
  );
}

/** Marque de l'app : chevrons de code sur un carré de 32 px à sa couleur, et son nom. */
export function BrandMark({ name }: { name?: string }) {
  const c = useTheme();
  return (
    <View style={s.brand}>
      <View
        style={[
          s.mark,
          { backgroundColor: c.accentSoft, boxShadow: `0 3px 0 -1px ${c.accentEdge}` },
        ]}
      >
        <Text
          style={[textStyles.label, { color: c.onAccentSoft, fontFamily: fontFamily.semibold }]}
        >
          ‹ ›
        </Text>
      </View>
      {name ? <Text style={[textStyles.label, { color: c.text }]}>{name}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  mark: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.md },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
