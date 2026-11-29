# Lot 7 bis : Ra Pilot au style du portfolio, plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** donner à Ra Budget, et au design partagé de toutes les apps Ra Pilot, l'apparence de la charte du portfolio : thème clair seul, une couleur par app, touches, Space Grotesk.

**Architecture :**

1. `@ra/ui` reçoit les jetons de la charte et des composants « touche ».
2. `@ra/apps` donne à chaque app sa couleur (face, tranche, encre).
3. Les écrans de Ra Budget sont repris par groupes, chacun vérifié dans le navigateur.
4. Le modèle d'e-mail prend les couleurs de la charte.

Rien ne touche à la base de données.

**Tech Stack :** TypeScript, React Native 0.88, React Native Web, Expo SDK 58, Expo Router, Vitest, Biome, `@expo-google-fonts/space-grotesk` (OFL, gratuit).

**Spec :** `docs/superpowers/specs/2026-11-28-ra-pilot-design.md` (écosystème) et `docs/superpowers/specs/2026-11-29-charte-portfolio-design.md` (ce chantier, qui fait autorité ici).

## Global Constraints

- Thème clair uniquement. Aucune lecture du mode sombre du téléphone, et `userInterfaceStyle: "light"`.
- Couleurs des apps : face, tranche et encre exactes, comme dans le tableau de la section 3 de la conception. Pour Ra Pilot, la couleur de texte sur fond porcelaine est `#2A2F3D`, car son encre blanche ne sert que sur la face ardoise.
- Le bouton principal est toujours ardoise : `#2A2F3D`, ombre `block-primary`, texte `#FFFFFF`.
- Les ombres `block`, `block-low`, `block-primary` et `block-pressed` reprennent à l'octet près les valeurs de la section 4 de la conception. La pression est une translation de 4 px, en 140 ms, sur `cubic-bezier(0.23, 1, 0.32, 1)`.
- Police : Space Grotesk 300, 400, 500 et 600 uniquement, sans graisse au-delà de 600. Graisse 300 pour les titres, 400 pour le texte, 500 pour les libellés.
- Rayons : 20 px (cartes), 14 px (boutons et lignes), 9 px (logo), 6 px (pastilles-cubes), 999 px (pilules).
- Majuscule en début de phrase, point médian « · » pour les métadonnées, pas d'emoji.
- `prefers-reduced-motion` est respecté : plus de translation à la pression.
- Aucun texte de l'interface ni des e-mails ne change de contenu. Seule l'apparence change.
- Tous les tests existants restent verts. Biome est vérifié uniquement sur les fichiers modifiés, car les fins de ligne CRLF sont déjà connues sur les autres.
- Aucune mise en production sans l'accord explicite de Raouf.

## Review Focus

1. **Texte sur une face colorée.** Il doit toujours être dans l'encre de cette couleur, jamais en `ink`, gris ou blanc, sauf sur l'ardoise. Le test de contraste de la tâche 1 le vérifie.
2. **Un écran qui garde une ancienne couleur écrite en dur**, par exemple `#FFFFFF` dans `teams/index.tsx`. La tâche 7 contrôle qu'aucune valeur hexadécimale ne reste hors de `@ra/ui` et `@ra/apps`.
3. **La touche sur iPhone et Android.** `boxShadow` à plusieurs couches avec `inset` est pris en charge par la nouvelle architecture de React Native 0.88. Si une couche ne rend pas, la tranche doit rester visible. La tâche 3 définit l'ombre à un seul endroit.
4. **Police pas encore chargée.** L'app doit s'afficher avec la police système en attendant Space Grotesk, sans écran blanc. Le chargement se fait dans la tâche 2.
5. **Pages publiques `/t/…` et `/invite/…`.** Elles sont ouvertes sans compte et doivent prendre le nouveau style elles aussi. Elles sont vérifiées dans la tâche 4.

---

### Task 1 : jetons de la charte et couleurs des apps

**Files :**

- Modify : `packages/shared/ui/src/palette.ts`
- Create : `packages/shared/ui/src/contrast.ts`
- Modify : `packages/shared/ui/test/palette.test.ts`
- Modify : `packages/shared/apps/src/index.ts`
- Modify : `packages/shared/apps/test/catalog.test.ts`
- Modify : `packages/shared/ui/src/index.ts`

**Interfaces :**

- Produces : `AccentColors = { face: string; edge: string; ink: string; text: string }`, une couleur d'app.
  - `face` est le fond coloré.
  - `edge` est sa tranche.
  - `ink` est le texte posé sur la face.
  - `text` est la couleur d'accent sur fond porcelaine.
- Produces : `Accent = AccentColors`. Il n'y a plus de `light` ni de `dark`.
- Produces : `createTheme(accent: Accent): Palette`, qui renvoie une seule palette.
- Produces : `Palette`.
  - Les clés gardées pour que les écrans compilent sont `background`, `surface`, `border`, `text`, `textMuted`, `warning`, `warningSoft`, `danger`, `accent` (= `text` de l'app), `accentSoft` (= `face`) et `onAccent` (= `#FFFFFF`).
  - Les clés ajoutées sont `edge`, `textSecondary`, `line2`, `accentEdge`, `onAccentSoft` (= `ink`), `primary` `#2A2F3D`, `primaryEdge` `#141822`, `onPrimary` `#FFFFFF`, `okBg`, `okInk`, `okEdge`, `okDot` et `focus` `#2F47C4`.
  - Les clés supprimées sont `accentPressed` et `surfaceMuted`. TypeScript signalera les usages, qui seront corrigés dans les tâches 4 à 6.
- Produces : `Tone` et `TONES` dans `palette.ts`.
  - `Tone` est le nom d'une famille de couleur : `"mint" | "honey" | "peri" | "clay" | "slate"`.
  - `TONES` associe chaque nom à `{ face, edge, ink }`, avec les valeurs de la charte (pour `slate`, l'encre est `#FFFFFF`).
- Produces : `contrastRatio(a: string, b: string): number`, selon la formule WCAG 2.
- Produces : `RA_APPS[i].accent: AccentColors`, avec les valeurs de la conception (section 3).

- [ ] **Step 1 : réécrire `palette.test.ts`**
  - « une seule palette claire aux couleurs de la charte » : `createTheme(menthe)` est égal à l'objet complet. On y trouve `background "#EEF0F4"`, `surface "#FFFFFF"`, `edge "#D9DDE6"`, `text "#161922"`, `textSecondary "#4B5263"`, `textMuted "#6E7586"`, `border "rgba(22, 25, 34, 0.10)"`, `line2 "rgba(22, 25, 34, 0.18)"`, `accent "#0B6B52"`, `accentSoft "#BDEBDC"`, `accentEdge "#86D3BA"`, `onAccentSoft "#0B6B52"`, `onAccent "#FFFFFF"`, `primary "#2A2F3D"`, `primaryEdge "#141822"`, `onPrimary "#FFFFFF"`, `okBg "#DDF5E6"`, `okInk "#155C33"`, `okEdge "#B5E3C6"`, `okDot "#22A355"`, `focus "#2F47C4"`, `warning "#A35A00"`, `warningSoft "#FBEBD3"` et `danger "#B4321F"`.
  - « refuse une couleur mal écrite » : `face: "vert"` provoque une erreur.
  - « contrastes lisibles » :
    - `contrastRatio("#161922", "#EEF0F4") > 15` ;
    - pour chaque ton de `TONES` sauf `peri`, `contrastRatio(ink, face) >= 4.5` ;
    - pour `peri`, le contraste est d'au moins 4,2 ;
    - `contrastRatio("#FFFFFF", "#2A2F3D") >= 4.5`.
- [ ] **Step 2 : réécrire le test des couleurs dans `catalog.test.ts`**
  - « donne à chaque app face, tranche, encre et couleur de texte » : toutes les valeurs sont hexadécimales et les faces sont uniques.
  - « garde l'adresse et le schéma de Ra Budget, en menthe » : `face "#BDEBDC"`, `edge "#86D3BA"`, `ink "#0B6B52"`, `text "#0B6B52"`.
  - « Ra Pilot est ardoise » : `face "#2A2F3D"`, `ink "#FFFFFF"`, `text "#2A2F3D"`.
- [ ] **Step 3 : lancer les tests.** Run : `pnpm --filter @ra/ui test; pnpm --filter @ra/apps test`. Expected : FAIL, car les clés et les valeurs ont changé.
- [ ] **Step 4 : implémenter** `palette.ts`, `contrast.ts` et le catalogue, puis les exporter depuis `index.ts`.
  - Il n'y a plus de `neutralDark`.
  - `createTheme` vérifie que les quatre couleurs sont hexadécimales.
- [ ] **Step 5 : relancer les tests.** Même commande. Expected : PASS.
- [ ] **Step 6 : commit** « Donne à Ra Pilot les couleurs de la charte du portfolio ». Les écrans ne compilent pas encore, ce qui est normal à cette étape. On le note dans le message.

### Task 2 : thème clair seul et police Space Grotesk

**Files :**

- Modify : `packages/shared/ui/src/theme.tsx`
- Create : `packages/shared/ui/src/fonts.ts`
- Modify : `packages/shared/ui/package.json`
- Modify : `apps/budget/package.json`
- Modify : `apps/budget/app.json`
- Modify : `apps/budget/src/app/_layout.tsx`
- Delete : `apps/budget/src/hooks/use-color-scheme.ts` et `use-color-scheme.web.ts`, après avoir vérifié qu'ils ne servent plus nulle part.
- Modify : `apps/budget/src/app/sign-in.tsx`, seulement pour le `useColorScheme` qu'il utilise.

**Interfaces :**

- Consumes : `createTheme` (tâche 1).
- Produces : `useTheme(): Palette`, qui ne lit plus le mode du téléphone.
- Produces : `fontFamily = { light, regular, medium, semibold }`, les noms de police chargés.
- Produces : `useRaFonts(): boolean`, qui charge les quatre graisses.
- Produces : `type`, un objet de styles de texte pour l'app :
  - `display` : 38 px, graisse 300, interligne 0,96, approche -0,045 em ;
  - `title` : 28 px, graisse 300, approche -0,035 em ;
  - `h3` : 20 px, graisse 400, approche -0,025 em ;
  - `body` : 16 px, interligne 1,6, graisse 400 ;
  - `label` : 15 px, graisse 500 ;
  - `kicker` : 13 px, graisse 500 ;
  - `meta` : 13 px, graisse 500, `fontVariant: ["tabular-nums"]`.

  Sur React Native, la graisse passe par `fontFamily`. On ne cumule pas `fontWeight` avec une police à graisse unique.

- [ ] **Step 1 : test** `type.test.ts`, « les styles de texte suivent la charte » :
  - `type.display.fontFamily === fontFamily.light` ;
  - `type.meta.fontVariant` contient `"tabular-nums"` ;
  - aucun style n'utilise de graisse au-delà de 600.
- [ ] **Step 2 :** lancer `pnpm --filter @ra/ui test`. Expected : FAIL, car le module `fonts` n'existe pas.
- [ ] **Step 3 : implémenter.**
  - Installer `@expo-google-fonts/space-grotesk` avec `pnpm --filter @ra/budget-app add @expo-google-fonts/space-grotesk`, à une version exacte. `@ra/ui` le déclare en dépendance paire.
  - Dans `_layout.tsx`, `useRaFonts()` garde l'écran de démarrage tant que la police n'est pas prête, puis le libère. En cas d'erreur, l'app continue avec la police système.
  - Dans `app.json`, `userInterfaceStyle: "light"` et les fonds de démarrage en `#EEF0F4`.
- [ ] **Step 4 :** lancer `pnpm --filter @ra/ui test`. Expected : PASS.
- [ ] **Step 5 : commit** « Passe Ra Pilot en thème clair seul avec Space Grotesk ».

### Task 3 : composants touche

**Files :**

- Create : `packages/shared/ui/src/shadows.ts`
- Modify : `packages/shared/ui/src/components.tsx`
- Create : `packages/shared/ui/src/surfaces.tsx`
- Test : `packages/shared/ui/test/shadows.test.ts`
- Modify : `packages/budget/core/src/categories.ts`
- Modify : `packages/budget/core/test/`, dans un nouveau `categories.test.ts`.

**Interfaces :**

- Consumes : `Palette`, `TONES` et `Tone` (tâche 1), `type` (tâche 2).
- Produces : `shadow`, qui contient les chaînes `block`, `block-low`, `block-primary` et `block-pressed`, exactes, au format `boxShadow`. Il contient aussi `slab(edgeColor: string, depth: 3 | 6)`, l'ombre `block` dont la tranche prend une autre couleur.
- Produces : `pressStyle(pressed: boolean, reduced: boolean)`, qui renvoie `{ transform: [{ translateY: 4 }] }` si `pressed && !reduced`, et `{}` sinon.
- Produces : `Button`, avec `variant: "primary" | "secondary" | "ghost" | "danger"` (mêmes noms qu'avant).
  - `primary` : face ardoise, ombre `block-primary`.
  - `secondary` et `danger` : face blanche, ombre `block-low`.
  - Pressé : `block-pressed` plus `pressStyle`.
  - Hauteur 50, marge interne 24, libellé `type.label`, icône de 16 px.
- Produces : `Field`, champ blanc de rayon 14, avec un filet `border` et un anneau de focus `focus` de 2 px.
- Produces : `Notice`, avec `tone` `"info"` (face de l'app et encre) ou `"error"` (`warningSoft` et `danger`), rayon 14.
- Produces : `Card({ tone?: "plain" | "accent"; children; style? })`. `plain` est blanc avec l'ombre `block`. `accent` prend la face de l'app avec `slab(accentEdge, 6)` et le texte en `onAccentSoft`. Rayon 20, marge interne 16.
- Produces : `StatusPill({ label; tone: "ok" | "warning" | "neutral" })`, une pilule avec un point de 7 px.
- Produces : `ToneChip({ tone: Tone; size?: 22 })`, une pastille-cube de rayon 6 avec la tranche `0 2px 0 -1px edge`.
- Produces : `Kicker({ children })`, en `type.kicker` et couleur `accent`.
- Produces : `BigNumber({ value; rest? })`, en `type.display`, avec `rest` en `textMuted` sur la ligne suivante.
- Produces : `categoryTone(category: Category): "mint" | "honey" | "peri" | "clay" | "slate"`, dans `@ra/core`. La répartition est celle de la conception (section 3, point 4).

- [ ] **Step 1 : tests.**
  - « ombres exactes de la charte » : les quatre chaînes sont égales, à l'octet près, aux valeurs de la conception (section 4).
  - « slab change seulement la tranche » : `slab("#86D3BA", 6)` contient `0 6px 0 -1px #86D3BA`.
  - « la pression descend de 4 px sauf en mouvement réduit » : on vérifie `pressStyle(true, false)`, `pressStyle(true, true)` et `pressStyle(false, false)`.
  - Dans `categories.test.ts`, « chaque catégorie a une famille de couleur » :
    - les 18 catégories ont un ton ;
    - `alimentation` est `mint`, `logement` est `honey`, `transport` est `peri`, `loisirs` est `clay` et `autre` est `slate`.
- [ ] **Step 2 :** lancer `pnpm --filter @ra/ui test; pnpm --filter @ra/core test`. Expected : FAIL.
- [ ] **Step 3 : implémenter.**
  - Le mouvement réduit est lu avec `AccessibilityInfo.isReduceMotionEnabled`, écouté une seule fois dans un crochet `useReducedMotion()` exporté par `@ra/ui`.
  - La transition de 140 ms n'existe que sur le web, avec `transitionDuration` et `transitionTimingFunction` via `Platform.select`. Sur mobile, la touche descend sans animation.
- [ ] **Step 4 :** même commande. Expected : PASS.
- [ ] **Step 5 : commit** « Ajoute les composants touche de la charte ».

### Task 4 : connexion, navigation et pages de lien

**Files :**

- `packages/shared/auth/src/sign-in-screen.tsx`
- `apps/budget/src/app/_layout.tsx`
- `apps/budget/src/app/(app)/_layout.tsx` : onglets avec la face blanche, l'actif en `accent`, l'inactif en `textMuted` et le filet `border`. La pastille de non-lus passe en `danger` avec un texte `onPrimary`.
- `apps/budget/src/app/sign-in.tsx`
- `apps/budget/src/components/sign-in-prompt.tsx`
- `apps/budget/src/app/t/[token].tsx`
- `apps/budget/src/app/invite/[token].tsx`
- `apps/budget/src/features/action-links/*.tsx`

**Interfaces :** Consumes : les composants de la tâche 3 et `type` (tâche 2).

Règles communes aux tâches 4 à 6, pour chaque fichier :

- les titres d'écran passent en `type.title` ;
- les grands montants passent en `BigNumber` ;
- les sections deviennent des `Card` ;
- les surtitres deviennent des `Kicker` ;
- tous les montants, dates et compteurs utilisent `type.meta` ou les chiffres tabulaires ;
- les icônes Lucide prennent `strokeWidth={1.75}` ;
- aucune graisse au-delà de 600, et aucune couleur écrite en dur.

- [ ] **Step 1 :** reprendre les fichiers selon ces règles.
- [ ] **Step 2 :** lancer `pnpm --filter @ra/budget-app typecheck`. Expected : PASS pour ces fichiers.
- [ ] **Step 3 : vérification dans le navigateur.**
  - Lancer `pnpm run build:site`, puis la configuration de lancement `site-local` (port 8788).
  - Ouvrir `/budget/sign-in`, `/budget/t/faux` et `/budget/invite/faux`, en largeur 375 px et en largeur ordinateur.
  - Ouvrir aussi la page du lien de réception avec la réponse simulée déjà utilisée au lot 7.
  - Expected : le style correspond à la maquette, et la console ne montre aucune erreur.
- [ ] **Step 4 : commit** « Redessine la connexion, la navigation et les pages de lien ».

### Task 5 : budget personnel

**Files :**

- `apps/budget/src/app/(app)/index.tsx`, `dashboard.tsx`, `history.tsx` et `profile.tsx`
- `apps/budget/src/features/dashboard/*.tsx`
  - `budget-card` : `BigNumber` plus une jauge de rayon 999 px. Le remplissage prend la face de l'app avec une bordure droite de 3 px `accentEdge`, sur un fond `background`.
  - `category-card` : `ToneChip` de `categoryTone(category)`, toujours suivi du nom.
  - Les graphiques de `trend-card` reprennent les mêmes tons.
- `apps/budget/src/features/expense/*.tsx`
- `apps/budget/src/features/receipts/*.tsx`
- `apps/budget/src/features/profile/*.tsx`

**Interfaces :** Consumes : la tâche 3 et `categoryTone`.

- [ ] **Step 1 :** reprendre les fichiers selon les règles communes de la tâche 4.
- [ ] **Step 2 :** lancer `pnpm --filter @ra/budget-app typecheck`. Expected : PASS.
- [ ] **Step 3 : vérification dans le navigateur.**
  - Raouf se connecte lui-même dans le panneau du navigateur, sur `localhost:8788/budget`. Je ne tape jamais son mot de passe.
  - Je fais ensuite des captures du tableau de bord, de l'ajout d'un achat (sans rien valider), de l'historique et du profil, en 375 px et en largeur ordinateur.
  - Expected : le style correspond à la maquette validée.
- [ ] **Step 4 : commit** « Redessine le budget personnel ».

### Task 6 : Teams

**Files :**

- `apps/budget/src/app/(app)/teams/**/*.tsx`
- `apps/budget/src/features/team-*/**/*.tsx`
- `apps/budget/src/features/teams/*.tsx`
  - `status-pill.tsx` devient un simple appel à `StatusPill`.
  - Le bilan « On te doit » utilise `Card tone="accent"`.

**Interfaces :** Consumes : la tâche 3.

- [ ] **Step 1 :** reprendre les fichiers selon les règles communes de la tâche 4.
- [ ] **Step 2 :** lancer `pnpm --filter @ra/budget-app typecheck`. Expected : PASS pour toute l'app.
- [ ] **Step 3 : vérification dans le navigateur**, avec Raouf connecté.
  - Captures de la liste des Teams, d'une Team (dépenses, chat, bilan), d'une dépense et des notifications.
  - Je n'envoie aucun message et je ne valide rien.
- [ ] **Step 4 : commit** « Redessine les Teams ».

### Task 7 : e-mails et contrôle final

**Files :**

- Modify : `supabase/functions/_shared/email-templates.ts`
- Test : `supabase/functions/_shared/email-templates.test.ts`

**Interfaces :** aucune nouvelle interface.

- [ ] **Step 1 : test.** « les e-mails suivent la charte » : pour un e-mail `confirm_receipts`, le HTML contient `#2A2F3D` (bouton) et `#EEF0F4` (fond), et ne contient plus l'ancien vert `#0E7C66`.
- [ ] **Step 2 :** lancer `pnpm run test:emails`. Expected : FAIL.
- [ ] **Step 3 : implémenter.**
  - Fond `#EEF0F4`, carte blanche de rayon 20, texte `#161922`, bouton ardoise de rayon 14 et 50 px de haut, texte blanc.
  - Police `"Space Grotesk", system-ui, -apple-system, "Segoe UI", sans-serif`.
  - Le contenu des textes ne change pas.
- [ ] **Step 4 :** lancer `pnpm run test:emails`. Expected : PASS, 14 tests.
- [ ] **Step 5 : contrôle « aucune couleur en dur ».**
  - Lancer `rg -n "#[0-9A-Fa-f]{6}" apps/budget/src` : aucun résultat.
  - Lancer `rg -n "fontWeight: \"[7-9]00\"" apps packages/shared` : aucun résultat.
  - Lancer `rg -n "useColorScheme" apps packages/shared --glob "!**/node_modules/**"` : aucun résultat.
- [ ] **Step 6 : tout lancer.**
  - `pnpm exec turbo run test typecheck` : tout est vert.
  - `pnpm exec biome check` sur les fichiers modifiés : OK.
  - `pnpm run test:tooling` : 10 tests, PASS.
- [ ] **Step 7 : commit** « Aligne les e-mails sur la charte du portfolio ».
- [ ] **Step 8 : mise en production, seulement avec l'accord explicite de Raouf.**
  1. `pnpm exec supabase functions deploy send-emails --use-api --yes`.
  2. `pnpm run build:site`.
  3. `pnpm dlx wrangler@3.114.0 pages deploy dist-site --project-name ra-budget --branch main --commit-dirty=true`.
  4. Contrôler `/budget/t/faux` en production.
