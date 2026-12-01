import type { ReactElement } from "react";

/**
 * Sur l'app native, la lecture automatique des tickets n'est pas branchée
 * (elle demanderait un module de vue web) : la saisie reste manuelle.
 * Sur le web (et le téléphone via le navigateur), voir ocr.web.tsx.
 */
export function useOcr(): {
  element: ReactElement | null;
  recognize: (dataUrl: string) => Promise<string>;
} {
  return {
    element: null,
    recognize: () => Promise.reject(new Error("ocr_unavailable")),
  };
}
