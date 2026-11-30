# Ra Pilot

Ra Pilot est un écosystème d'applications avec **un seul compte** : un portail central et des apps séparées qui partagent la connexion, le design et la langue.

| App            | Rôle                                                       | Adresse web                         | État           |
| -------------- | ---------------------------------------------------------- | ----------------------------------- | -------------- |
| **Ra Pilot**   | Portail : tes apps, leurs résumés, Paramètres (Ra Racine)  | https://ra-pilot.pages.dev/         | En ligne       |
| **Ra Budget**  | Dépenses personnelles et partagées (Teams)                 | https://ra-pilot.pages.dev/budget/  | En ligne       |
| **Ra Devis**   | Devis                                                      | https://ra-pilot.pages.dev/devis/   | Bientôt        |
| **Ra Sign**    | Signature de documents                                     | https://ra-pilot.pages.dev/sign/    | Bientôt        |
| **Ra CRM**     | Suivi des clients                                          | https://ra-pilot.pages.dev/crm/     | Bientôt        |

L'ancienne adresse https://ra-budget.pages.dev redirige vers Ra Pilot, liens des e-mails compris.

## Organisation

```
apps/          pilot, budget, devis, sign, crm (Expo : web, iPhone, Android)
packages/
  shared/      @ra/ui, @ra/auth, @ra/i18n, @ra/apps (communs à toutes les apps)
  budget/      @ra/core, @ra/parser, @ra/assistant, @ra/insights, @ra/team (logique de Ra Budget)
supabase/      migrations, fonction send-emails, tests SQL (pilot/, budget/, security.sql)
tooling/       configuration TypeScript, scripts (site, nouvelle app, répétition de migration)
docs/          architecture, une fiche par app, rapport de restructuration
.github/       CI à chaque envoi, publication automatique à chaque fusion dans main
```

Détails : [docs/architecture.md](docs/architecture.md). Fiches : [docs/apps/](docs/apps/).

## Outils (tous gratuits)

pnpm 10 et Turborepo, TypeScript, Expo SDK 58 et Expo Router, React Native Web, Supabase (Postgres, Auth, Storage, fonctions Edge), Brevo pour les e-mails, Cloudflare Pages pour le site, GitHub Actions, Vitest, Biome. Police Space Grotesk (licence OFL).

## Démarrer

```powershell
pnpm install
```

Chaque app a besoin d'un fichier `apps/<app>/.env`, copié depuis `.env.example`, avec l'URL du projet Supabase et sa **clé publique** (`sb_publishable_…`). Ce fichier n'est jamais publié.

```powershell
pnpm --filter @ra/pilot-app web
```

```powershell
pnpm --filter @ra/budget-app start
```

`web` ouvre l'app dans le navigateur ; `start` affiche un QR code pour Expo Go (ajouter `--tunnel` hors du même wifi).

## Vérifier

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

```powershell
pnpm build:site
```

Les tests SQL tournent sur la vraie base, dans une transaction toujours annulée :

```powershell
pnpm exec supabase db query --remote --yes -f supabase/tests/security.sql
```

## Mise en ligne

- **Chaque envoi** sur GitHub lance la CI (`.github/workflows/ci.yml`).
- **Chaque fusion dans `main`** dont la CI passe publie le site sur Cloudflare Pages, projet `ra-pilot` (`.github/workflows/deploy.yml`).
- Les secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, secrets Supabase) sont saisis par le propriétaire du projet, jamais écrits dans le code.

## Ajouter une app

```powershell
node tooling/scripts/new-app.mjs <id>
```

L'app doit d'abord figurer dans le catalogue `@ra/apps` (`packages/shared/apps/src/index.ts`) et dans `SITE_APPS` (`tooling/scripts/assemble-site.mjs`). Son espace de données se crée par une nouvelle migration Supabase.
