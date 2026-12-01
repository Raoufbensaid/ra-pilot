# Ra Pilot : règles de travail pour Claude Code

Vue d'ensemble : [README.md](README.md). Architecture : [docs/architecture.md](docs/architecture.md). Fiches des apps : [docs/apps/](docs/apps/).

## 1. La personne et ses règles

- **Raouf**, propriétaire du projet. Il n'est pas développeur : le guider pas à pas, **une étape par message**, et vérifier soi-même les fichiers et les différences avant de lui demander une confirmation.
- **Langue** : répondre **uniquement en français, en le tutoyant**. Les apps tutoient aussi leurs utilisateurs.
- **Ne rien modifier, déplacer ou développer sans son autorisation explicite de commencer.**
- **Budget : 0 €.** Uniquement des outils gratuits ou open source. Aucune API payante ne doit devenir indispensable ; si un service risque de devenir payant, le dire et proposer une alternative.
- **Secrets** : ne jamais demander ni recevoir de clé ou de mot de passe (clé Brevo, clés `service_role` ou `secret` de Supabase, mot de passe de la base, clé Cloudflare). Raouf les saisit lui-même (`supabase secrets set`, secrets GitHub). Seules l'URL et la clé publique (`sb_publishable_…`) vont dans `apps/<app>/.env`, jamais publié.
- **Production** (migration, redéploiement de `send-emails`, publication Cloudflare, `git push`, fusion, renommage) : **demander son accord avant chaque action**.
- **Git** : ne jamais forcer un `push` ni réécrire l'historique distant sans autorisation explicite. Avant toute opération importante : vérifier l'état Git, repérer les modifications non sauvegardées, travailler sur une branche dédiée, prévoir un retour en arrière, éviter toute suppression irréversible.
- **Accès manquant** : dire précisément ce qu'il faut, ne jamais prétendre avoir fait l'opération.
- **Isolation** : une app ne doit pas pouvoir accéder librement aux données d'une autre (passerelles nommées seulement).
- **Décisions métier** : poser la question au lieu de décider à sa place.

## 2. Le projet

Monorepo pnpm + Turborepo, dépôt GitHub `Raoufbensaid/ra-pilot` (anciennement `ra-budget`), branche `main` ; une branche par chantier.

- **Apps** (`apps/*`, Expo SDK 58, Expo Router, React Native Web) : `pilot` (portail), `budget`, `devis`, `sign`, `crm`.
- **Paquets communs** (`packages/shared/*`) : `@ra/ui`, `@ra/auth`, `@ra/i18n`, `@ra/apps`.
- **Logique de Ra Budget** (`packages/budget/*`) : `@ra/core`, `@ra/parser`, `@ra/assistant`, `@ra/insights`, `@ra/team`. Ces noms ne changent pas.
- **Logique des autres apps** : `@ra/devis-core`, `@ra/sign-core`, `@ra/crm-core` (`packages/<app>/core`).
- **Montants** : toujours en centimes entiers ; calculs financiers déterministes, sans IA.
- **Textes** : `fr.ts` et `en.ts` avec les mêmes clés.
- **Design** : charte du portfolio (thème clair seul, Space Grotesk, ombres « touche », bouton principal ardoise, une couleur par app : Pilot ardoise, Budget menthe, Devis miel, Sign pervenche, CRM argile). Les pastilles des catégories restent multicolores. Voir `docs/superpowers/specs/2026-11-29-charte-portfolio-design.md`. Utiliser `Text` et `TextInput` de `@ra/ui`, jamais ceux de React Native directement.
- **Pièges** : pas d'icône `TriangleAlert` (utiliser `TriangleExclamationPoint`) ; pas de `forwardRef` avec React 19 ici ; les types de WebView doivent être re-typés.

## 3. Supabase (offre gratuite)

- **Projet** `ekhcgjbleslgkwxkplxu` (eu-west-1), un schéma par app : `pilot`, `budget`, `crm`, `devis`, `sign`.
- **Écritures** uniquement par des fonctions `security definer` (`search_path = ''`) avec erreurs codées ; tables en lecture seule protégées par la RLS ; `audit_logs` en ajout seul.
- **Passerelles entre apps** : `budget.pilot_summary()` et les `<app>.pilot_dashboard()` de budget, devis, sign et crm, toutes lues par le portail.
- **Migrations** dans `supabase/migrations` : ne jamais modifier une migration déjà envoyée. Répéter d'abord avec `tooling/scripts/rehearse-migration.mjs`.
- **Commandes** (toujours `--remote`) :

  ```powershell
  pnpm exec supabase db push --remote --dry-run
  ```

  ```powershell
  pnpm exec supabase db query --remote --yes -f supabase/tests/security.sql
  ```

- **Tests SQL** : `supabase/tests/security.sql` et `supabase/tests/<schéma>/*.sql` (pilot, budget, devis, sign, crm). Transaction annulée, faux utilisateurs `@test.local`, variables de session avec un point (`s.t1`). `security.sql` fige la liste exacte des fonctions ouvertes : toute ouverture nouvelle s'y ajoute volontairement.
- **`config push`** touche aussi l'authentification et le stockage : lancer `supabase config diff` avant et garder les valeurs distantes.
- **Stockage** : buckets privés `receipts` (un dossier par Team) et `sign-documents` (PDF de Ra Sign, un dossier par compte).

## 4. E-mails

- Codes de connexion : SMTP Brevo, réglé dans le tableau de bord Supabase.
- E-mails de Ra Budget : `budget.email_outbox`, puis la fonction `send-emails` (API Brevo). Modèles : `supabase/functions/_shared/email-templates.ts`.
- Secrets de la fonction (saisis par Raouf) : `BREVO_API_KEY`, `MAIL_FROM`, `SITE_URL=https://ra-pilot.pages.dev/budget`.
- Redéployer, avec accord :

  ```powershell
  pnpm exec supabase functions deploy send-emails --no-verify-jwt --use-api --yes
  ```

## 5. Site et mise en ligne

- **Site** : https://ra-pilot.pages.dev (Cloudflare Pages, projet `ra-pilot`). Portail à la racine, apps sous `/budget`, `/devis`, `/sign`, `/crm`.
- **Automatique** : chaque fusion dans `main` dont la CI passe publie le site (`.github/workflows/deploy.yml`).
- **À la main**, avec accord : `pnpm build:site` avec `EXPO_PUBLIC_SITE_URL=https://ra-pilot.pages.dev`, puis :

  ```powershell
  pnpm dlx wrangler@3.114.0 pages deploy dist-site --project-name ra-pilot --branch main
  ```

  Toujours **Wrangler 3** : la version 4 veut convertir le projet en Worker. Un aperçu se publie avec `--branch apercu`.
- **Ancien site** : le projet `ra-budget` ne sert plus qu'une redirection 301 vers ra-pilot (`tooling/redirect-ra-budget`).
- **Mobile** : Expo Go, `pnpm --filter @ra/budget-app start` (ajouter `--tunnel` hors du même wifi ; si Metro ne trouve plus un paquet, `--clear`).

## 6. Vérifications avant de livrer

```powershell
pnpm exec biome check .
```

```powershell
pnpm typecheck
```

```powershell
pnpm test
```

```powershell
pnpm test:emails
```

```powershell
pnpm test:tooling
```

Puis les tests SQL si la base a changé, et une vérification dans le navigateur pour toute interface touchée.

- **Développement** : écrire d'abord le test, le voir échouer, puis corriger.
- **Commits** : en français.
- **Fins de ligne** : les avertissements CRLF en local sont normaux ; la CI vérifie sur LF avec `biome ci .`.
- **Bash et apostrophes** : les heredocs cassent sur les apostrophes françaises ; écrire les gros textes avec l'outil d'écriture de fichiers.

## 7. Pistes notées

- Organisations multi-utilisateurs avant de vendre Devis ou CRM à une entreprise ; abonnements ; import de comptes par clé API (en attente).
- Ra Budget : enregistrer les dépenses d'une session sans compte après l'inscription ; pour un invité sans e-mail à qui le créateur doit de l'argent, c'est le créateur qui confirme (décision métier à prendre).
- Annotations CI non bloquantes : actions GitHub encore en Node 20, trois suggestions `optionalChain` dans `@ra/parser`.
