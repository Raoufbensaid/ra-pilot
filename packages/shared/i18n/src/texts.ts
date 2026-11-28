import { en } from "./en";
import { type CommonMessages, fr } from "./fr";

export type { CommonMessages };

export const commonTexts = { fr, en } as const;

type Tree = { [key: string]: string | Tree };

/** Ajoute les textes d'une app aux textes communs ; ceux de l'app l'emportent. */
export function mergeTexts<C extends object, A extends object>(common: C, app: A): C & A {
  const out: Tree = { ...(common as Tree) };
  for (const [key, value] of Object.entries(app as Tree)) {
    const base = out[key];
    out[key] =
      typeof value === "object" && typeof base === "object" ? mergeTexts(base, value) : value;
  }
  return out as C & A;
}
