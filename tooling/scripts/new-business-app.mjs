// Génère la coquille d'une app d'entreprise Ra Pilot (Ra Time, Ra Stock…) :
// configuration Expo copiée de Ra CRM, connexion commune, vérification avant
// activation, organisation courante et menu (@ra/kit). L'app écrit ensuite ses
// écrans dans src/app/(app) et son menu dans src/nav.tsx.
//
// Lancer : node tooling/scripts/new-business-app.mjs time
// Le fichier .env (URL + clé publique) est recopié de Ra CRM s'il existe ; il
// n'est jamais suivi par Git.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(import.meta.url), "../../..");

/** Les apps d'entreprise : nom, espace de la base et couleur d'encre. */
export const BUSINESS_APPS = {
  time: { name: "Ra Time", schema: "timeclock", ink: "#0B5579", scheme: "ratime" },
  expense: { name: "Ra Expense", schema: "expense", ink: "#3F5708", scheme: "raexpense" },
  stock: { name: "Ra Stock", schema: "stock", ink: "#5E3F14", scheme: "rastock" },
  project: { name: "Ra Project", schema: "project", ink: "#4A2AA8", scheme: "raproject" },
  support: { name: "Ra Support", schema: "support", ink: "#0A5B56", scheme: "rasupport" },
  planning: { name: "Ra Planning", schema: "planning", ink: "#93204F", scheme: "raplanning" },
  rh: { name: "Ra RH", schema: "rh", ink: "#2E3F66", scheme: "rarh" },
  achats: { name: "Ra Achats", schema: "achats", ink: "#7A2475", scheme: "raachats" },
  docs: { name: "Ra Docs", schema: "docs", ink: "#45423A", scheme: "radocs" },
  flow: { name: "Ra Flow", schema: "flow", ink: "#8E1724", scheme: "raflow" },
};

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

export function businessAppFiles(id, crmPackage, crmAppJson) {
  const app = BUSINESS_APPS[id];
  if (!app) throw new Error(`App d'entreprise inconnue : ${id}`);
  const deps = { ...crmPackage.dependencies, "@ra/kit": "workspace:*" };
  delete deps["@ra/crm-core"];
  if (existsSync(join(ROOT, "packages", id, "core", "package.json")))
    deps[`@ra/${id}-core`] = "workspace:*";
  const pkg = { ...crmPackage, name: `@ra/${id}-app`, dependencies: deps };

  const expo = structuredClone(crmAppJson.expo);
  expo.name = app.name;
  expo.slug = `ra-${id}`;
  expo.scheme = app.scheme;
  expo.android.adaptiveIcon.backgroundColor = app.ink;
  expo.plugins[1][1].backgroundColor = app.ink;
  expo.experiments.baseUrl = `/${id}`;

  const supabase = `/**
 * Client Supabase de ${app.name} : espace « ${app.schema} » par défaut. Le compte,
 * l'organisation et l'activation passent par l'espace commun « pilot ».
 */
import { createSupabaseClient } from "@ra/auth";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Faux si le fichier .env n'est pas encore rempli. */
export const supabaseConfigured = Boolean(url && key);

export const supabase = createSupabaseClient({ url, key, schema: "${app.schema}" });
`;

  const layout = `import "@/i18n";
import { findApp } from "@ra/apps";
import { ActivationGate, SessionProvider, useSession } from "@ra/auth";
import { OrgProvider } from "@ra/kit";
import { ThemeProvider, useRaFonts, useTheme } from "@ra/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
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
  const app = findApp("${id}");
  if (!app) throw new Error("${app.name} absent du catalogue des apps");
  return app.accent;
})();

function RootNavigator() {
  const c = useTheme();
  const { session, loading: sessionLoading } = useSession();
  const fontsReady = useRaFonts();
  const loading = sessionLoading || !fontsReady;
  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;

  return (
    <ActivationGate appId="${id}" appName="${app.name}">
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
`;

  const appLayout = `import { AppShell, ErrorNotice, Loading, useOrg } from "@ra/kit";
import { Slot } from "expo-router";
import { View } from "react-native";
import { useNav } from "@/nav";

/** Coquille de ${app.name} : menu, organisation courante, page. */
export default function AppLayout() {
  const { org, loading, error } = useOrg();
  const items = useNav();
  return (
    <AppShell appId="${id}" items={items}>
      {loading ? <Loading /> : null}
      {error ? (
        <View style={{ padding: 24 }}>
          <ErrorNotice error={error} />
        </View>
      ) : null}
      {org ? <Slot /> : null}
    </AppShell>
  );
}
`;

  const signIn = `import { findApp } from "@ra/apps";
import { SignInScreen } from "@ra/auth";
import { language } from "@/i18n";
import { supabaseConfigured } from "@/lib/supabase";

export default function SignIn() {
  const app = findApp("${id}");
  return (
    <SignInScreen
      appName={app?.name ?? "${app.name}"}
      tagline={app?.tagline[language] ?? ""}
      configured={supabaseConfigured}
    />
  );
}
`;

  return {
    "package.json": json(pkg),
    "app.json": json({ expo }),
    "src/lib/supabase.ts": supabase,
    "src/app/_layout.tsx": layout,
    "src/app/(app)/_layout.tsx": appLayout,
    "src/app/sign-in.tsx": signIn,
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const id = process.argv[2];
  const dir = join(ROOT, "apps", id ?? "");
  if (!id || existsSync(join(dir, "package.json"))) {
    throw new Error(`Donne un identifiant d'app nouvelle (déjà là : ${dir})`);
  }
  const crm = join(ROOT, "apps/crm");
  const files = businessAppFiles(
    id,
    JSON.parse(readFileSync(join(crm, "package.json"), "utf8")),
    JSON.parse(readFileSync(join(crm, "app.json"), "utf8")),
  );
  for (const [rel, content] of Object.entries(files)) {
    const path = join(dir, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  for (const rel of ["tsconfig.json", ".gitignore", ".env.example", "assets"]) {
    cpSync(join(crm, rel), join(dir, rel), { recursive: true });
  }
  if (existsSync(join(crm, ".env"))) cpSync(join(crm, ".env"), join(dir, ".env"));
  console.log(`Coquille créée : apps/${id}`);
}
