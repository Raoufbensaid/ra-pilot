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
  const app = findApp("sign");
  if (!app) throw new Error("Ra Sign absent du catalogue des apps");
  return app.accent;
})();

function RootNavigator() {
  const c = useTheme();
  const { session, loading: sessionLoading } = useSession();
  const fontsReady = useRaFonts();
  // Inscrit Ra Sign parmi les apps du compte (sans effet si c'est déjà fait).
  useActivateApp("sign");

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
        <Stack.Screen name="index" />
        <Stack.Screen name="request/new" />
        <Stack.Screen name="request/[id]" />
      </Stack.Protected>
      {/* Page publique : la personne signe sans compte. */}
      <Stack.Screen name="s/[token]" />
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
