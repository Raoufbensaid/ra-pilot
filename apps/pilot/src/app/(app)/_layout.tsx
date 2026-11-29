import { Stack } from "expo-router";

/** Portail connecté : l'accueil et les Paramètres. */
export default function AppLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
