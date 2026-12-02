import "@/i18n";
import { findApp } from "@ra/apps";
import { ActivationGate, SessionProvider, useSession } from "@ra/auth";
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
  const app = findApp("crm");
  if (!app) throw new Error("Ra CRM absent du catalogue des apps");
  return app.accent;
})();

function RootNavigator() {
  const c = useTheme();
  const { session, loading: sessionLoading } = useSession();
  const fontsReady = useRaFonts();

  const loading = sessionLoading || !fontsReady;
  const isPublic = false;
  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;

  return (
    <ActivationGate appId="crm" appName="Ra CRM" bypass={isPublic}>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}
      >
        <Stack.Protected guard={session === null}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Protected guard={session !== null}>
          <Stack.Screen name="(app)" />
          <Stack.Screen name="contact/[id]" />
          <Stack.Screen name="contact/edit" />
          <Stack.Screen name="deal/edit" />
          <Stack.Screen name="task/edit" />
        </Stack.Protected>
      </Stack>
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
