# Restructuration Ra Pilot : plan d'exécution

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** transformer le monorepo de Ra Budget en écosystème Ra Pilot (portail, apps séparées, paquets communs, un espace de données par app), sans perte pour Ra Budget, en local et sur GitHub.

**Architecture :**

- un monorepo pnpm + Turborepo, avec `apps/*` (pilot, budget, devis, sign, crm) et `packages/shared/*` et `packages/budget/*` ;
- un projet Supabase, avec un espace par app (`pilot`, `budget`…) et des passerelles contrôlées ;
- un site Cloudflare unique, avec un chemin par app ;
- des tests et une mise en ligne par GitHub Actions.

**Tech Stack :** pnpm 10, Turborepo, Expo SDK 58 / Expo Router, Supabase (Postgres, Auth, Storage, Edge Functions), Vitest, Biome, GitHub Actions, Cloudflare Pages (Wrangler 3).

**Spec :** `docs/superpowers/specs/2026-11-28-ra-pilot-design.md`.

## Global Constraints

- **Branche de travail** `restructure/ra-pilot`. `main` n'est modifiée que par une fusion acceptée par Raouf. Jamais de `push --force`, ni de réécriture de l'historique.
- **Production** (migration envoyée, redéploiement de `send-emails`, publication Cloudflare, `git push`, renommage du dépôt) : l'accord explicite de Raouf avant chaque action.
- **Secrets saisis par Raouf seulement** : `BREVO_API_KEY`, `SITE_URL`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`. `supabase secrets set` est bloqué pour l'assistant.
- **Les noms des paquets `@ra/core`, `@ra/parser`, `@ra/assistant`, `@ra/insights` et `@ra/team` ne changent pas.**
- **Données** : aucune perte (3 comptes, 3 dépenses, 4 Teams à la date du plan). Les liens e-mail déjà envoyés doivent rester valides.
- **Budget de 0 €** ; les montants en centimes entiers.
- **Textes** : français et anglais (`fr.ts` et `en.ts` avec les mêmes clés) ; l'application tutoie.
- **Chaque lot se termine** par `pnpm test`, `pnpm exec biome check .` et la vérification des types de chaque app. Si la base a changé, il faut aussi les tests SQL.
- **Tests SQL** : en transaction annulée, avec de faux utilisateurs `@test.local`. Les noms de variables de session contiennent un point.

## Review Focus

1. Les liens profonds web sous un chemin (`/budget/t/<jeton>`, `/budget/invite/<jeton>`, `/budget/teams/<id>`), et la redirection depuis `ra-budget.pages.dev`, doivent ouvrir la bonne page, même en rechargeant.
2. Après la bascule de la base, le temps réel (discussion, notifications, dépenses, bilan) doit continuer d'arriver : les abonnements doivent viser l'espace `budget`.
3. `send-emails` doit trouver `claim_outbox` et `complete_outbox` dans l'espace `budget` (en-têtes d'espace PostgREST).
4. Une personne connectée sur le portail doit l'être aussi sur `/budget`, sans nouvelle connexion, et la déconnexion doit valoir partout.
5. L'inscription d'un nouveau compte doit créer `pilot.profiles` (déclencheur `handle_new_user`). L'ouverture de Ra Budget doit activer l'app pour ce compte.

Chacun de ces points a un test ou une vérification dans le lot qui le concerne.

---

### Task 1: Nouvelle arborescence

**Files :**

- Déplacer :
  - `apps/mobile`, qui devient `apps/budget` ;
  - `packages/{core,parser,assistant,insights,team}`, qui vont dans `packages/budget/` ;
  - `tsconfig.base.json`, qui devient `tooling/typescript/base.json`.
- Modifier :
  - `pnpm-workspace.yaml` (`apps/*`, `packages/shared/*`, `packages/budget/*`) ;
  - les `tsconfig.json` (chemin `extends`) ;
  - `package.json` racine (scripts) ;
  - `apps/budget/package.json` (`name`: `@ra/budget-app`) ;
  - `biome.json` si des chemins y figurent.

**Interfaces :** produit les chemins utilisés par toutes les tâches suivantes.

- [ ] **Étape 1 :** déplacer avec `git mv`, pour garder l'historique des fichiers.
- [ ] **Étape 2 :** `pnpm install`. Attendu : aucune erreur, et le lien `@ra/*` est résolu.
- [ ] **Étape 3 :** `pnpm test`. Attendu : 10 tâches réussies, avec les mêmes nombres de tests qu'avant (core 4, team 24, insights 24, parser 189, assistant 40).
- [ ] **Étape 4 :** vérifier les types (`pnpm exec tsc --noEmit` dans `apps/budget`) et Biome. Attendu : aucune erreur.
- [ ] **Étape 5 :** `pnpm --filter @ra/budget-app exec expo export -p web`. Attendu : `Exported: dist`.
- [ ] **Étape 6 :** commit « Range le projet en apps et paquets Ra Pilot ».

### Task 2: Ra Budget servi sous /budget et assemblage du site

**Files :**

- Modifier `apps/budget/app.json` (`experiments.baseUrl: "/budget"`).
- Créer :
  - `tooling/scripts/assemble-site.mjs`, qui construit chaque app web et regroupe le résultat dans `dist-site/` (portail à la racine, `budget/`…) ;
  - `tooling/scripts/assemble-site.test.mjs`.

**Interfaces :**

- **Produit** `assembleSite({ apps: [{ dir, path }] }) -> void`, plus le fichier `_redirects`.
- Le fichier `_redirects` contient une ligne `"/<path>/*  /<path>/index.html  200"` par app, et la redirection de la racine vers le portail.

- [ ] **Étape 1 :** test (Vitest) de la génération de `_redirects`. Pour `[{ path: "budget" }, { path: "crm" }]`, on attend les lignes `/budget/*  /budget/index.html  200` et `/crm/*  /crm/index.html  200`. Le voir échouer.
- [ ] **Étape 2 :** écrire `assemble-site.mjs` (génération testable séparée de la construction).
- [ ] **Étape 3 :** test au vert, puis assemblage local, puis serveur statique local. Ouvrir dans le navigateur `/budget`, `/budget/t/faux` (page « Lien indisponible ») et `/budget/sign-in`. Attendu : les pages s'affichent, rechargement compris.
- [ ] **Étape 4 :** commit.

### Task 3: Paquet @ra/ui

**Files :**

- Créer `packages/shared/ui/` (`package.json` `@ra/ui`, `src/theme.ts`, `src/components.tsx`, `src/date-picker.tsx`, `src/date-picker.web.tsx`, `src/confirm.ts`, `src/index.ts`) et son test.
- Modifier les imports dans `apps/budget`, et supprimer les copies dans `apps/budget/src`.

**Interfaces :**

- **Produit** :
  - `createTheme(accent: { light: string; dark: string }) -> { light: Palette; dark: Palette }` ;
  - `ThemeProvider({ accent, children })` et `useTheme(): Palette` ;
  - `Button`, `Field`, `Notice`, `DatePicker`, `confirm`, avec des signatures identiques aux actuelles.
- `react` et `react-native` sont déclarés en `peerDependencies`.

- [ ] **Étape 1 :** test : `createTheme` garde les couleurs neutres actuelles et applique l'accent (`accent`, `accentPressed`, `accentSoft`) en clair et en sombre. Pour l'accent Budget, on doit retrouver exactement la palette actuelle de `apps/budget/src/theme.ts`. Le voir échouer.
- [ ] **Étape 2 :** déplacer le code, puis ajouter `createTheme` et `ThemeProvider`.
- [ ] **Étape 3 :** tests, types et Biome au vert. Construction web, puis vérification dans le navigateur que l'écran Ajouter et la connexion ont la même apparence (capture avant et après).
- [ ] **Étape 4 :** commit.

### Task 4: Paquets @ra/auth, @ra/i18n et @ra/apps

**Files :**

- Créer `packages/shared/auth/`, `packages/shared/i18n/` et `packages/shared/apps/`, avec leurs tests.
- Modifier `apps/budget` : `lib/supabase.ts`, `features/auth/*`, `app/sign-in.tsx` et `i18n/*` utilisent les paquets.

**Interfaces :**

- **`@ra/auth`** :
  - `createSupabaseClient({ url, key, schema }) -> SupabaseClient` ;
  - `SessionProvider`, `useSession()` et `SignInScreen({ appName, onGuest? })`.
- **`@ra/i18n`** : `setupI18n({ fr, en })`, qui fusionne les textes communs (`common.*`, `auth.*`, `profile.*`) et ceux de l'app.
- **`@ra/apps`** : `RA_APPS: RaApp[]` et `findApp(id)`.
  - Un `RaApp` contient `{ id, name, tagline, icon, accent: { light, dark }, webPath, scheme, status: "available" | "soon" }`.
  - Entrées : `pilot` (`webPath` « / »), `budget` (`/budget`, `rabudget`, available), `devis`, `sign`, `crm` (soon).

- [ ] **Étape 1 :** tests `@ra/apps` (identifiants, chemins et schémas uniques ; une couleur d'accent claire et sombre par app ; `findApp("budget")?.webPath === "/budget"`) et `@ra/i18n` (les clés communes existent en français et en anglais, et les clés d'une app ne sont pas écrasées). Les voir échouer.
- [ ] **Étape 2 :** écrire les paquets et brancher Ra Budget.
- [ ] **Étape 3 :** tests, types, Biome et construction au vert. Dans le navigateur : la connexion, puis « Continuer sans compte », puis le résumé de session, tout fonctionne.
- [ ] **Étape 4 :** commit.

### Task 5: Base de données, espaces pilot et budget (préparation testée)

**Files :**

- Créer :
  - `supabase/migrations/20261128100000_ra_pilot_schemas.sql` ;
  - `tooling/scripts/gen-budget-move.mjs`, qui génère, à partir des définitions réelles, la réécriture des corps de fonctions de `public.` vers `budget.` ;
  - `supabase/tests/pilot/pilot.sql`.
- Déplacer `supabase/tests/*.sql` dans `supabase/tests/budget/`, en remplaçant les références `public.` des objets Ra Budget par `budget.`.
- Modifier `supabase/config.toml` (`[api] schemas`) et `supabase/tests/security.sql`, qui contrôle chaque espace.

**Interfaces :**

- **Espace `pilot`** :
  - tables `profiles(id, display_name, locale)`, `apps(id, name)` et `user_apps(user_id, app_id, activated_at)` ;
  - fonctions `activate_app(p_app text)`, `my_apps()` et `set_display_name(p_name text)` (déplacée et étendue aux noms de Team de `budget.team_members`).
- **Espace `budget`** : tout l'existant, plus `settings(user_id, monthly_budget_cents)` et la passerelle `pilot_summary()`, qui renvoie `{ month_cents, pending_teams, actions_waiting }`.
- **Espaces `crm`, `devis` et `sign`** : vides.
- **`handle_new_user`** crée `pilot.profiles`.

- [ ] **Étape 1 :** écrire `pilot.sql`, qui vérifie :
  - l'inscription crée un profil ;
  - `activate_app` est idempotente et refuse une app inconnue ;
  - `my_apps` ne montre que ses activations ;
  - `budget.pilot_summary` renvoie la somme du mois et le nombre de Teams en attente ;
  - une personne non connectée ne lit rien.

  Écrire aussi `security.sql` étendu, avec la liste attendue par espace.
- [ ] **Étape 2 :** générer la migration avec le script (déplacement des tables et des fonctions, réécriture des corps avec `check_function_bodies` désactivé, `budget.settings` rempli à partir de `profiles.monthly_budget_cents`).
- [ ] **Étape 3 : répétition sans risque.** Un fichier `begin; <migration>; <les 10 tests budget>; <pilot.sql>; <security.sql>; rollback;` lancé avec `db query`. Attendu : tous les tests passent, et la base n'est pas modifiée (comptages identiques avant et après).
- [ ] **Étape 4 :** commit (migration non envoyée).

### Task 6: Bascule de la base et de Ra Budget (production, avec accord)

**Files :**

- Modifier `apps/budget` :
  - client sur l'espace `budget` par défaut ;
  - profil et pseudo via `pilot` ;
  - budget mensuel via `budget.settings` ;
  - abonnements temps réel avec `schema: "budget"` ;
  - activation de l'app à l'ouverture.
- Modifier `supabase/functions/send-emails/index.ts` : en-têtes `Accept-Profile` et `Content-Profile: budget`.

- [ ] **Étape 1 :** adapter l'app et la fonction. Types et construction au vert.
- [ ] **Étape 2 :** demander l'accord de Raouf et annoncer quelques minutes d'indisponibilité.
- [ ] **Étape 3 :**
  - exposer les espaces (`config diff`, puis `config push` des seules lignes `[api]`, en gardant les valeurs distantes ; ou le tableau de bord, par Raouf) ;
  - `db push --dry-run` puis `db push` ;
  - redéployer `send-emails` ;
  - publier Ra Budget sur l'adresse actuelle.
- [ ] **Étape 4 :** vérifications :
  - les 10 tests budget, `pilot.sql` et `security.sql` en production ;
  - l'e-mail d'essai part et arrive ;
  - les comptages de données sont identiques à l'export ;
  - `/t/faux` répond dans le navigateur.
- [ ] **Étape 5 :** commit.

### Task 7: Confirmation globale de réception (Team, section 8.7)

**Files :**

- Créer une migration `…_team_confirm_all.sql`.
- Modifier :
  - `supabase/tests/budget/team_settlement.sql` et `team_scenarios.sql` ;
  - `supabase/functions/_shared/email-templates.ts` et son test ;
  - `apps/budget/src/features/action-links/*` et `app/t/[token].tsx`.

**Interfaces :**

- Nouveau type de lien `confirm_receipts`, un par couple invité créancier et bilan.
- `token_view` renvoie `{ receipts: { total_remaining_cents, lines: [{ repayment_id, from_name, amount_cents, confirmed_cents, remaining_cents }] } }`.
- `token_act(p_token, 'confirm_all')` confirme tout le reste. `token_act(p_token, 'confirm', … , p_amounts jsonb)` confirme des montants par ligne.
- Le type d'e-mail `confirm_receipts` remplace `confirm_repayment` pour les invités créanciers. Un nouveau lien part tant qu'il reste un montant.

- [ ] **Étape 1 :** tests SQL. Exemple de la section 10 : A et B doivent 100 € chacun à C.
  - Un seul e-mail pour C, avec un total de 200 €.
  - `confirm_all` solde la Team.
  - Variante partielle : 100 € pour A et 40 € pour B donnent un nouveau lien, avec un reste de 60 €.
  - Montant supérieur au reste : `invalid_amount`.
  - Lien réutilisé : `link_used`.

  Test du modèle d'e-mail (sujet, total, lien `/t/`). Les voir échouer.
- [ ] **Étape 2 :** écrire la migration, le modèle et la page (total, détail par personne, bouton « Je confirme avoir reçu la totalité de mon argent », montants partiels).
- [ ] **Étape 3 :** tests au vert, puis vérification de la page dans le navigateur avec une réponse simulée.
- [ ] **Étape 4 :** demander l'accord, puis envoyer la migration et redéployer `send-emails`. Commit.

### Task 8: Portail Ra Pilot (web et mobile)

**Files :**

- Créer `apps/pilot/`, une app Expo (`name` « Ra Pilot », `scheme` `rapilot`), avec :
  - `src/app/_layout.tsx`, `sign-in.tsx` (`SignInScreen` de `@ra/auth`) ;
  - `(app)/index.tsx` (tableau de bord), `(app)/settings.tsx` (Ra Racine) ;
  - `features/apps/*` et `i18n/*`.

**Interfaces :**

- **Consomme** `@ra/ui`, `@ra/auth`, `@ra/i18n`, `@ra/apps`, ainsi que `pilot.my_apps`, `pilot.activate_app` et `budget.pilot_summary`.
- **Ouvrir une app** :
  - web : `window.location.assign(app.webPath)` ;
  - mobile : `Linking.openURL(\`${app.scheme}://\`)`, et à défaut l'adresse web.

- [ ] **Étape 1 :** test (Vitest) de la logique pure du tableau de bord : `groupApps(RA_APPS, activated)` renvoie `{ active, available, soon }` dans l'ordre du catalogue. Le voir échouer, puis l'écrire.
- [ ] **Étape 2 :** écrans du tableau de bord (cartes d'apps, résumé Ra Budget) et des Paramètres (pseudo, apps activées, langue, déconnexion).
- [ ] **Étape 3 :** construction web, puis assemblage du site, puis vérification dans le navigateur :
  - le portail affiche les apps ;
  - « Ouvrir Ra Budget » mène à `/budget` ;
  - la session est partagée, avec un compte de test fourni par Raouf ou un parcours sans compte.

  Ensuite, `expo start` sur un port distinct pour Expo Go.
- [ ] **Étape 4 :** commit.

### Task 9: Coquilles Ra Devis, Ra Sign et Ra CRM

**Files :**

- Créer `tooling/scripts/new-app.mjs` (génère une app à partir de `@ra/apps`) et son test.
- Créer `apps/devis/`, `apps/sign/` et `apps/crm/` (connexion commune, page « Bientôt disponible », activation à l'ouverture, `baseUrl` `/<id>`).

- [ ] **Étape 1 :** test du générateur : pour `crm`, il produit `app.json` avec le nom « Ra CRM », le slug `ra-crm`, le `scheme` `racrm` et `baseUrl` `/crm`. Le voir échouer, puis l'écrire.
- [ ] **Étape 2 :** générer les 3 apps, puis les ajouter à l'assemblage du site.
- [ ] **Étape 3 :** construction et assemblage. Dans le navigateur, `/crm`, `/devis` et `/sign` affichent leur page.
- [ ] **Étape 4 :** commit.

### Task 10: GitHub Actions et site Ra Pilot

**Files :**

- Créer `.github/workflows/ci.yml` et `.github/workflows/deploy.yml`.
- Créer `tooling/redirect-ra-budget/_redirects` (`/* https://ra-pilot.pages.dev/budget/:splat 301`).

- [ ] **Étape 1 :**
  - `ci.yml` : pnpm 10, Node 20, `pnpm install --frozen-lockfile`, puis Biome, vérification des types, `pnpm test`, `pnpm test:emails` et l'assemblage du site ;
  - `deploy.yml` : à chaque fusion dans `main`, et seulement si `ci` réussit, il lance `wrangler@3 pages deploy dist-site --project-name ra-pilot`.
- [ ] **Étape 2 :** envoyer la branche (avec accord). Attendu : `ci` au vert sur GitHub.
- [ ] **Étape 3 :** guider Raouf pour la clé Cloudflare et les secrets GitHub. Créer le projet Pages `ra-pilot` (avec accord).
- [ ] **Étape 4 :** guider Raouf pour `SITE_URL=https://ra-pilot.pages.dev/budget`.
- [ ] **Étape 5 :** publier la redirection sur le projet `ra-budget` (avec accord). Vérifier qu'une adresse `ra-budget.pages.dev/t/<jeton>` aboutit sur `ra-pilot.pages.dev/budget/t/<jeton>`.
- [ ] **Étape 6 :** commit.

### Task 11: Documentation, fusion et renommages

**Files :**

- Créer `README.md` (écosystème, démarrage, commandes), `docs/architecture.md`, `docs/apps/{pilot,budget,devis,sign,crm}.md`, `docs/rapport-ra-pilot.md` (changements, arborescence avant et après, vérifications) et `CLAUDE.md` (règles de travail, à partir de `docs/resume-projet.md` mis à jour).
- Modifier `docs/team-scenarios.md` (chemins des tests).

- [ ] **Étape 1 :** écrire la documentation.
- [ ] **Étape 2 :** relecture finale de toute la branche :
  - `security.sql` en production ;
  - les tests complets ;
  - les points de la Review Focus vérifiés un par un.
- [ ] **Étape 3 :** demander l'accord, puis fusionner dans `main` (fusion directe si possible) et envoyer. `deploy` publie le site, puis on vérifie que `/` et `/budget` sont en ligne.
- [ ] **Étape 4 :** avec accord :
  - `gh repo rename ra-pilot` ;
  - `git remote set-url origin …/ra-pilot.git` ;
  - `git fetch`, puis vérification que le local et GitHub sont identiques.
- [ ] **Étape 5 :** guider Raouf pour renommer le dossier local en `D:\Claude Code\ra-pilot`, hors de cette conversation, et rouvrir Claude Code dans le nouveau dossier.
