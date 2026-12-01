import { useTheme } from "@ra/ui";
import { Slot } from "expo-router";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MenuBar, Sidebar, useWide } from "@/features/shell/nav";
import { backdrop } from "@/lib/backdrop";

/**
 * Portail connecté : le menu (à gauche sur grand écran, en haut sur téléphone)
 * et la page choisie (accueil, page d'une app, Réglages).
 */
export default function AppLayout() {
  const c = useTheme();
  const wide = useWide();
  return (
    <SafeAreaView style={[{ flex: 1, backgroundColor: c.background }, backdrop]}>
      <View style={{ flex: 1, flexDirection: wide ? "row" : "column" }}>
        {wide ? <Sidebar /> : <MenuBar />}
        <View style={{ flex: 1 }}>
          <Slot />
        </View>
      </View>
    </SafeAreaView>
  );
}
