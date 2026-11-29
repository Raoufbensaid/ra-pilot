// Génère la coquille d'une app Ra Pilot à partir du catalogue (@ra/apps) :
// connexion commune, page « Bientôt disponible », activation à l'ouverture,
// servie sous /<id> sur le site. Les dépendances sont celles du portail.
//
// Lancer : node tooling/scripts/new-app.mjs crm
// Le fichier .env n'est jamais créé ici : il se copie à la main (clé publique).
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(import.meta.url), "../../..");
const VALID_ID = /^[a-z][a-z0-9-]*$/;

/** Couleur de chaque app dans la charte, pour l'écran de démarrage. */
const SPLASH = { devis: "#7A5200", sign: "#2F47C4", crm: "#A63A12" };

function portalPackage() {
  return JSON.parse(readFileSync(join(ROOT, "apps/pilot/package.json"), "utf8"));
}

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** Contenu de chaque fichier de la coquille, par chemin relatif. */
export function appFiles(app, base = portalPackage()) {
  if (!VALID_ID.test(app.id)) throw new Error(`Identifiant d'app invalide : ${app.id}`);
  const { id, name } = app;

  const pkg = {
    name: `@ra/${id}-app`,
    version: "1.0.0",
    main: "expo-router/entry",
    dependencies: base.dependencies,
    devDependencies: base.devDependencies,
    scripts: {
      start: "expo start",
      web: "expo start --web",
      typecheck: "tsc --noEmit",
      "build:web": "expo export -p web",
    },
    private: true,
  };

  const appJson = {
    expo: {
      name,
      slug: `ra-${id}`,
      version: "1.0.0",
      orientation: "portrait",
      icon: "./assets/images/icon.png",
      scheme: app.scheme,
      userInterfaceStyle: "light",
      android: {
        adaptiveIcon: {
          backgroundColor: SPLASH[id] ?? "#2A2F3D",
          foregroundImage: "./assets/images/android-icon-foreground.png",
          backgroundImage: "./assets/images/android-icon-background.png",
          monochromeImage: "./assets/images/android-icon-monochrome.png",
        },
        predictiveBackGestureEnabled: false,
      },
      web: { output: "single", favicon: "./assets/images/favicon.png" },
      plugins: [
        "expo-router",
        [
          "expo-splash-screen",
          {
            backgroundColor: SPLASH[id] ?? "#2A2F3D",
            image: "./assets/images/splash-icon.png",
            imageWidth: 76,
          },
        ],
        "expo-localization",
      ],
      experiments: { baseUrl: app.webPath, typedRoutes: true, reactCompiler: true },
    },
  };

  const tsconfig = `{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true,
    "paths": {
      "@/*": ["./src/*"],
      "@/assets/*": ["./assets/*"]
    }
  },
  "include": ["**/*.ts", "**/*.tsx", ".expo/types/**/*.ts", "expo-env.d.ts"]
}
`;

  const supabase = `/**
 * Client Supabase de ${name}. L'app n'a pas encore de données à elle : elle se
 * sert du compte commun (espace « pilot ») pour la connexion et l'activation.
 */
import { createSupabaseClient } from "@ra/auth";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Faux si le fichier .env n'est pas encore rempli. */
export const supabaseConfigured = Boolean(url && key);

export const supabase = createSupabaseClient({ url, key, schema: "pilot" });
`;

  const i18n = `import { setupI18n } from "@ra/i18n";

const fr = {
  soon: {
    kicker: "Bientôt",
    title: "arrive bientôt",
    body: "${name} est en préparation. Ton compte est prêt : tu retrouveras l'app ici dès son ouverture.",
    back: "Retour à Ra Pilot",
    signOut: "Se déconnecter",
  },
};

const en: typeof fr = {
  soon: {
    kicker: "Coming soon",
    title: "is coming soon",
    body: "${name} is on its way. Your account is ready: you'll find the app here as soon as it opens.",
    back: "Back to Ra Pilot",
    signOut: "Sign out",
  },
};

/** Textes de ${name}, ajoutés aux textes communs de Ra Pilot (connexion…). */
export const language = setupI18n({ fr, en });
`;

  const layout = `import "@/i18n";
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
  const app = findApp("${id}");
  if (!app) throw new Error("${name} absent du catalogue des apps");
  return app.accent;
})();

function RootNavigator() {
  const c = useTheme();
  const { session, loading: sessionLoading } = useSession();
  const fontsReady = useRaFonts();
  // Inscrit ${name} parmi les apps du compte (sans effet si c'est déjà fait).
  useActivateApp("${id}");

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
      </Stack.Protected>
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
`;

  const signIn = `import { findApp } from "@ra/apps";
import { SignInScreen } from "@ra/auth";
import { language } from "@/i18n";
import { supabaseConfigured } from "@/lib/supabase";

export default function SignIn() {
  const app = findApp("${id}");
  return (
    <SignInScreen
      appName={app?.name ?? "${name}"}
      tagline={app?.tagline[language] ?? ""}
      configured={supabaseConfigured}
    />
  );
}
`;

  const index = `/** Page d'attente de ${name} : l'app arrive bientôt dans Ra Pilot. */
import { findApp } from "@ra/apps";
import {
  BrandMark,
  Button,
  Card,
  Kicker,
  type Palette,
  space,
  Text,
  textStyles,
  useTheme,
} from "@ra/ui";
import * as Linking from "expo-linking";
import { useTranslation } from "react-i18next";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { language } from "@/i18n";
import { supabase } from "@/lib/supabase";

const app = findApp("${id}");
const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? "https://ra-budget.pages.dev";

function openPilot() {
  if (Platform.OS === "web") window.location.assign("/");
  else void Linking.openURL(\`\${SITE_URL}/\`);
}

export default function ComingSoon() {
  const { t } = useTranslation();
  const c = useTheme();
  const s = styles(c);
  return (
    <SafeAreaView style={s.safe}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.column}>
          <BrandMark name={app?.name ?? "${name}"} />
          <View>
            <Kicker>{t("soon.kicker")}</Kicker>
            <Text style={s.display} accessibilityRole="header">
              {app?.name ?? "${name}"}
            </Text>
            <Text style={[s.display, { color: c.textFaint }]}>{t("soon.title")}</Text>
          </View>
          <Card tone="accent">
            <Text style={s.tagline}>{app?.tagline[language]}</Text>
            <Text style={s.body}>{t("soon.body")}</Text>
          </Card>
          <Button label={t("soon.back")} onPress={openPilot} />
          <Button
            variant="ghost"
            label={t("soon.signOut")}
            onPress={() => void supabase.auth.signOut()}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    scroll: { flexGrow: 1, padding: space.lg },
    column: { width: "100%", maxWidth: 560, alignSelf: "center", gap: space.lg },
    display: { ...textStyles.display, color: c.text, marginTop: space.xs },
    tagline: { ...textStyles.label, color: c.onAccentSoft },
    body: { ...textStyles.body, color: c.onAccentSoft },
  });
`;

  return {
    "package.json": json(pkg),
    "app.json": json(appJson),
    "tsconfig.json": tsconfig,
    ".gitignore": "node_modules/\n.expo/\ndist/\nweb-build/\nexpo-env.d.ts\n.env\n",
    "src/lib/supabase.ts": supabase,
    "src/i18n/index.ts": i18n,
    "src/app/_layout.tsx": layout,
    "src/app/sign-in.tsx": signIn,
    "src/app/index.tsx": index,
  };
}

/** Écrit la coquille dans apps/<id> ; refuse d'écraser une app existante. */
export function writeApp(app, root = ROOT) {
  const dir = join(root, "apps", app.id);
  if (existsSync(dir)) throw new Error(`apps/${app.id} existe déjà : rien n'est écrasé`);
  for (const [path, content] of Object.entries(appFiles(app))) {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  cpSync(join(root, "apps/pilot/assets"), join(dir, "assets"), { recursive: true });
  cpSync(join(root, "apps/pilot/.env.example"), join(dir, ".env.example"));
  return dir;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const id = process.argv[2];
  const { findApp } = await import("../../packages/shared/apps/src/index.ts");
  const app = findApp(id ?? "");
  if (!app || app.id === "pilot") {
    console.error("Usage : node tooling/scripts/new-app.mjs <devis|sign|crm>");
    process.exit(1);
  }
  console.log(`Créée : ${writeApp(app)}`);
}
