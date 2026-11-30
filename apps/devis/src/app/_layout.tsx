import "@/i18n";
import { findApp } from "@ra/apps";
import { SessionProvider, useActivateApp, useSession } from "@ra/auth";
import { ThemeProvider, useRaFonts, useTheme } from "@ra/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { supabase } from "@/lib/supabase";

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();
const accent = (() => {
  const app = findApp("devis");
  if (!app) throw new Error("Ra Devis absent du catalogue des apps");
  return app.accent;
})();

function RootNavigator() {
  const c = useTheme();
  const { session, loading: sessionLoading } = useSession();
  const fontsReady = useRaFonts();
  // Inscrit Ra Devis parmi les apps du compte (sans effet si c'est déjà fait).
  useActivateApp("devis");

  const loading = sessionLoading || !fontsReady;
  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
      <Stack.Protected guard={session === null}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={session !== null}>
        <Stack.Screen name="(app)" />
        <Stack.Screen name="quote/[id]" />
        <Stack.Screen name="quote/edit" />
      </Stack.Protected>
      {/* Page publique : le client répond au devis sans compte. */}
      <Stack.Screen name="q/[token]" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider accent={accent}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <SessionProvider client={supabase}>
            <StatusBar style="dark" />
            <RootNavigator />
          </SessionProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}
