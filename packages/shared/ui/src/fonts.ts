/**
 * Typographie de la charte : Space Grotesk seule, de 300 à 600. Sur mobile, la
 * graisse passe par le nom de la police (une police par graisse), jamais par
 * fontWeight, pour éviter un faux gras.
 */

export const fontFamily = {
  light: "SpaceGrotesk_300Light",
  regular: "SpaceGrotesk_400Regular",
  medium: "SpaceGrotesk_500Medium",
  semibold: "SpaceGrotesk_600SemiBold",
} as const;

const tight = (size: number, em: number) => ({ fontSize: size, letterSpacing: em * size });

/** Styles de texte de l'app, à la taille d'un téléphone. */
export const textStyles = {
  display: { fontFamily: fontFamily.light, ...tight(38, -0.045), lineHeight: 38 * 0.96 },
  title: { fontFamily: fontFamily.light, ...tight(28, -0.035), lineHeight: 28 * 1.02 },
  h3: { fontFamily: fontFamily.regular, ...tight(20, -0.025), lineHeight: 20 * 1.08 },
  body: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 16 * 1.6 },
  label: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 20 },
  kicker: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 13 * 1.4 },
  meta: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
    lineHeight: 13 * 1.5,
    fontVariant: ["tabular-nums" as const],
  },
} as const;

/** Police Space Grotesk correspondant à une graisse (rien au-delà de 600). */
export function fontForWeight(weight: string | number | undefined): string {
  if (weight === undefined || weight === "normal") return fontFamily.regular;
  if (weight === "bold") return fontFamily.semibold;
  const n = Number(weight);
  if (n <= 300) return fontFamily.light;
  if (n <= 400) return fontFamily.regular;
  if (n <= 500) return fontFamily.medium;
  return fontFamily.semibold;
}
