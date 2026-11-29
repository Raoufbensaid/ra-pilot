import { SpaceGrotesk_300Light } from "@expo-google-fonts/space-grotesk/300Light";
import { SpaceGrotesk_400Regular } from "@expo-google-fonts/space-grotesk/400Regular";
import { SpaceGrotesk_500Medium } from "@expo-google-fonts/space-grotesk/500Medium";
import { SpaceGrotesk_600SemiBold } from "@expo-google-fonts/space-grotesk/600SemiBold";
import { useFonts } from "expo-font";

/**
 * Charge Space Grotesk (licence OFL, fichiers fournis avec l'app : aucun
 * appel à un service). Vrai quand la police est prête ou en cas d'échec :
 * l'app s'affiche alors avec la police du système plutôt que de rester vide.
 */
export function useRaFonts(): boolean {
  const [loaded, error] = useFonts({
    SpaceGrotesk_300Light,
    SpaceGrotesk_400Regular,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
  });
  return loaded || error !== null;
}
