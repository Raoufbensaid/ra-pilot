import { type ReactNode, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";
import { textStyles } from "./fonts";
import { pressTransition, useReducedMotion } from "./motion";
import { type Palette, radius, space } from "./palette";
import { pressStyle, shadow } from "./shadows";
import { useTheme } from "./theme";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
}

/** Bouton « touche » : ardoise (principal) ou blanc, qui s'enfonce de 4 px au clic. */
export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  loading,
  icon,
}: ButtonProps) {
  const c = useTheme();
  const s = styles(c);
  const reduced = useReducedMotion();
  const inactive = disabled || loading;
  const raised = variant !== "ghost";
  const textColor =
    variant === "primary"
      ? c.onPrimary
      : variant === "danger"
        ? c.danger
        : variant === "ghost"
          ? c.accent
          : c.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={(state) => {
        const { pressed } = state;
        const focused = (state as { focused?: boolean }).focused;
        return [
          s.button,
          pressTransition(reduced),
          variant === "primary" && { backgroundColor: c.primary, boxShadow: shadow.blockPrimary },
          (variant === "secondary" || variant === "danger") && {
            backgroundColor: c.surface,
            boxShadow: shadow.blockLow,
          },
          variant === "ghost" && s.ghost,
          raised && pressed && !inactive && { boxShadow: shadow.blockPressed },
          raised && !inactive && pressStyle(pressed, reduced),
          !raised && pressed && { opacity: 0.6 },
          focused && {
            outlineColor: c.focus,
            outlineStyle: "solid",
            outlineWidth: 2,
            outlineOffset: 3,
          },
          inactive && { opacity: 0.5 },
        ];
      }}
    >
      {loading ? <ActivityIndicator color={textColor} /> : icon}
      <Text style={[textStyles.label, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

interface FieldProps extends TextInputProps {
  label: string;
  error?: string | null;
}

/** Champ de saisie blanc, filet fin, anneau pervenche au focus. */
export function Field({ label, error, style, onFocus, onBlur, ...props }: FieldProps) {
  const c = useTheme();
  const s = styles(c);
  const [focused, setFocused] = useState(false);
  return (
    <View style={s.field}>
      <Text style={[textStyles.kicker, { color: c.textSecondary }]}>{label}</Text>
      <TextInput
        placeholderTextColor={c.textMuted}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          s.input,
          focused && { boxShadow: `0 0 0 3px ${c.background}, 0 0 0 5px ${c.focus}` },
          error ? { borderColor: c.danger } : null,
          style,
        ]}
        {...props}
      />
      {error ? <Text style={[textStyles.meta, { color: c.danger }]}>{error}</Text> : null}
    </View>
  );
}

/** Message court : information (couleur de l'app) ou erreur. */
export function Notice({ text, tone = "info" }: { text: string; tone?: "info" | "error" }) {
  const c = useTheme();
  const s = styles(c);
  return (
    <Text
      style={[
        s.notice,
        tone === "error"
          ? { color: c.danger, backgroundColor: c.warningSoft }
          : { color: c.onAccentSoft, backgroundColor: c.accentSoft },
      ]}
    >
      {text}
    </Text>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    button: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: space.sm,
      minHeight: 50,
      paddingHorizontal: space.xl,
      borderRadius: radius.md,
    },
    ghost: { backgroundColor: "transparent", minHeight: 40 },
    field: { gap: space.xs },
    input: {
      ...textStyles.body,
      minHeight: 50,
      backgroundColor: c.surface,
      borderColor: c.border,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: space.lg,
      color: c.text,
    },
    notice: {
      ...textStyles.body,
      fontSize: 14,
      lineHeight: 20,
      padding: space.md,
      borderRadius: radius.md,
      overflow: "hidden",
    },
  });
