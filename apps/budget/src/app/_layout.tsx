import "@/i18n";
import { ActivationGate, SessionProvider, useSession } from "@ra/auth";
import { ThemeProvider, useRaFonts, useTheme } from "@ra/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { budgetAccent } from "@/accent";
import { supabase } from "@/lib/supabase";

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

/** Navigation : connexion, application (en partie sans compte) et pages des liens. */
function RootNavigator() {
  const c = useTheme();
  const { session, loading: sessionLoading } = useSession();
  // Space Grotesk : l'écran de démarrage reste affiché le temps de la charger.
  const fontsReady = useRaFonts();
  const loading = sessionLoading || !fontsReady;
  // Pages publiques (liens reçus) : jamais bloquées par l'activation.
  const path = usePathname();
  const isPublic = path.startsWith("/t/") || path.startsWith("/invite/");

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;

  return (
    <ActivationGate appId="budget" appName="Ra Budget" bypass={isPublic}>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}
      >
        {/* Sans compte, on arrive sur la connexion ; « Continuer sans compte »
          ouvre l'app, où seuls l'ajout et son résumé marchent sans connexion. */}
        <Stack.Protected guard={session === null}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Screen name="(app)" />
        {/* Pages des liens reçus par e-mail : ouvertes avec ou sans connexion. */}
        <Stack.Screen name="t/[token]" />
        <Stack.Screen name="invite/[token]" />
      </Stack>
    </ActivationGate>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider accent={budgetAccent}>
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
