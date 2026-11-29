/**
 * En-tête des écrans de Ra Budget : la marque, et à droite le retour vers le
 * portail Ra Pilot (toutes les apps du compte).
 */
import { BrandMark, type Palette, radius, shadow, space, Text, textStyles, useTheme } from "@ra/ui";
import { LayoutGrid } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { openPilot } from "@/lib/open-pilot";

export function AppHeader() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  return (
    <View style={s.row}>
      <BrandMark name="Ra Budget" />
      <Pressable
        onPress={() => void openPilot()}
        accessibilityRole="link"
        accessibilityLabel={t("pilot.backA11y")}
        hitSlop={8}
        style={({ pressed }) => [s.pill, pressed && s.pressed]}
      >
        <LayoutGrid size={14} color={c.text} strokeWidth={1.75} />
        <Text style={s.label}>{t("pilot.back")}</Text>
      </Pressable>
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    pill: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.xs,
      paddingHorizontal: space.md,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: c.surface,
      boxShadow: shadow.blockLow,
    },
    pressed: { transform: [{ translateY: 2 }], boxShadow: shadow.blockPressed },
    label: { ...textStyles.meta, color: c.text },
  });
