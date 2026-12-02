import "@/i18n";
import { findApp } from "@ra/apps";
import { ActivationGate, SessionProvider, useSession } from "@ra/auth";
import { OrgProvider } from "@ra/kit";
import { ThemeProvider, useRaFonts, useTheme } from "@ra/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { supabase } from "@/lib/supabase";

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
});
const accent = (() => {
  const app = findApp("support");
  if (!app) throw new Error("Ra Support absent du catalogue des apps");
  return app.accent;
})();

function RootNavigator() {
  const c = useTheme();
  const { session, loading: sessionLoading } = useSession();
  const fontsReady = useRaFonts();
  const loading = sessionLoading || !fontsReady;
  // Pages publiques (contact et suivi d'une demande) : sans compte, sans activation.
  const path = usePathname();
  const isPublic = path.startsWith("/f/") || path.startsWith("/s/");
  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;

  return (
    <ActivationGate appId="support" appName="Ra Support" bypass={isPublic}>
      <OrgProvider>
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}
        >
          <Stack.Protected guard={session === null}>
            <Stack.Screen name="sign-in" />
          </Stack.Protected>
          <Stack.Protected guard={session !== null}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          <Stack.Screen name="f/[key]" />
          <Stack.Screen name="s/[token]" />
        </Stack>
      </OrgProvider>
    </ActivationGate>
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
