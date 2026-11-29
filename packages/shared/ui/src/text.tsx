import type { ComponentProps } from "react";
import { Text as RNText, TextInput as RNTextInput, StyleSheet, type TextStyle } from "react-native";
import { fontForWeight } from "./fonts";

/**
 * Applique Space Grotesk : la graisse demandée (fontWeight) devient la police
 * de cette graisse, pour un rendu identique sur le web, iPhone et Android.
 */
function withFont(style: ComponentProps<typeof RNText>["style"]): TextStyle {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (flat.fontFamily) return flat;
  const { fontWeight, ...rest } = flat;
  return { ...rest, fontFamily: fontForWeight(fontWeight) };
}

/** Texte de l'app (remplace Text de react-native). La référence passe avec les autres props. */
export function Text({ style, ...props }: ComponentProps<typeof RNText>) {
  return <RNText style={withFont(style)} {...props} />;
}

/** Champ de saisie de l'app (remplace TextInput de react-native). */
export function TextInput({ style, ...props }: ComponentProps<typeof RNTextInput>) {
  return <RNTextInput style={withFont(style)} {...props} />;
}
