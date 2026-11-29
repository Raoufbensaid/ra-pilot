import { Platform } from "react-native";

/**
 * Fond du portail : la porcelaine avec les deux halos du portfolio (pervenche
 * en haut à droite, argile en bas à gauche). Sur téléphone, la porcelaine unie.
 */
export const backdrop: object =
  Platform.OS === "web"
    ? {
        backgroundImage:
          "radial-gradient(circle at 100% 0%, rgba(180, 195, 255, 0.35), transparent 55%), radial-gradient(circle at 0% 100%, rgba(255, 181, 156, 0.22), transparent 55%)",
      }
    : {};
