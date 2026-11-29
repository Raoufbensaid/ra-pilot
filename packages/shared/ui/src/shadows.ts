/**
 * La touche de la charte : un liseré clair en haut, une tranche pleine dessous,
 * une ombre portée diffuse. Au clic, elle descend de 4 px et la tranche
 * s'écrase. Valeurs exactes du portfolio, au format boxShadow.
 */

const BLOCK_HIGHLIGHT = "0 1px 0 rgba(255, 255, 255, 0.9) inset";

/** Ombre « block » dont la tranche prend une autre couleur ou hauteur. */
export function slab(edgeColor: string, depth: 3 | 6): string {
  return depth === 6
    ? `${BLOCK_HIGHLIGHT}, 0 6px 0 -1px ${edgeColor}, 0 22px 40px -22px rgba(22, 25, 34, 0.35)`
    : `${BLOCK_HIGHLIGHT}, 0 3px 0 -1px ${edgeColor}, 0 10px 18px -12px rgba(22, 25, 34, 0.3)`;
}

export const shadow = {
  block: slab("#D9DDE6", 6),
  blockLow: slab("#D9DDE6", 3),
  blockPrimary:
    "0 1px 0 rgba(255, 255, 255, 0.15) inset, 0 5px 0 0 #141822, 0 18px 30px -16px rgba(22, 25, 34, 0.6)",
  blockPressed: "0 1px 0 0 #D9DDE6, 0 0 0 1px rgba(22, 25, 34, 0.10)",
} as const;

/** Déplacement d'une touche pressée (aucun en mouvement réduit). */
export function pressStyle(
  pressed: boolean,
  reduced: boolean,
): { transform?: { translateY: number }[] } {
  return pressed && !reduced ? { transform: [{ translateY: 4 }] } : {};
}
