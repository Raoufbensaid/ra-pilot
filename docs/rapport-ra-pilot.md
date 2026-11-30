# Rapport de la restructuration Ra Pilot

- **Période** : du 28 au 30 novembre 2026.
- **Branche** : `restructure/ra-pilot`, fusionnée dans `main` à la fin du chantier.
- **Point de retour** : étiquette Git `avant-ra-pilot`, plus l'export JSON des tables du 28/11/2026 (`D:\Claude Code\Sauvegardes Ra Pilot\2026-11-28`, hors Git).
- **Conception** : [superpowers/specs/2026-11-28-ra-pilot-design.md](superpowers/specs/2026-11-28-ra-pilot-design.md). **Plan** : [superpowers/plans/2026-11-28-ra-pilot-restructuration.md](superpowers/plans/2026-11-28-ra-pilot-restructuration.md).

## 1. Ce qui a changé

Ra Budget n'est plus le projet principal : c'est une app de l'écosystème **Ra Pilot**, avec un compte unique, un portail et des fondations partagées.

| Lot   | Contenu                                                                                                                        |
| ----- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1-2   | Nouvelle arborescence ; Ra Budget servi sous `/budget` ; assemblage d'un site unique                                           |
| 3-4   | Paquets communs `@ra/ui`, `@ra/auth`, `@ra/i18n`, `@ra/apps`                                                                   |
| 5-6   | Base : schémas `pilot` et `budget` (données déplacées sans copie), passerelle `budget.pilot_summary()` ; bascule en production |
| 7     | Ra Budget : confirmation globale de réception pour un invité créancier (un seul lien)                                          |
| 7 bis | Toutes les interfaces et les e-mails redessinés selon la charte du portfolio (thème clair, une couleur par app)                |
| 8     | Portail Ra Pilot (web et mobile) avec Paramètres « Ra Racine »                                                                 |
| 9     | Coquilles Ra Devis, Ra Sign et Ra CRM, générées par script                                                                     |
| 10    | CI GitHub Actions, publication automatique sur `ra-pilot.pages.dev`, redirection de `ra-budget.pages.dev`                      |
| 11    | Documentation, fusion dans `main`, renommage du dépôt                                                                          |

## 2. Arborescence avant et après

**Avant** (`avant-ra-pilot`) :

```
apps/mobile/                 Ra Budget
packages/core, parser, assistant, insights, team
supabase/migrations, functions, tests (schéma public)
```

**Après** :

```
apps/pilot, budget, devis, sign, crm
packages/shared/ui, auth, i18n, apps
packages/budget/core, parser, assistant, insights, team
supabase/migrations, functions, tests/pilot, tests/budget, tests/security.sql
tooling/typescript, scripts, redirect-ra-budget
docs/architecture.md, apps/, rapport-ra-pilot.md
.github/workflows/ci.yml, deploy.yml
```

L'historique Git a été conservé : les fichiers ont été déplacés (`git mv`), jamais recréés.

## 3. En ligne

| Service     | Adresse ou nom                                                                     |
| ----------- | ---------------------------------------------------------------------------------- |
| Site        | https://ra-pilot.pages.dev (projet Cloudflare `ra-pilot`)                          |
| Ancien site | https://ra-budget.pages.dev : redirection 301 vers ra-pilot                        |
| Base        | Supabase `ekhcgjbleslgkwxkplxu`, schémas `pilot`, `budget`, `crm`, `devis`, `sign` |
| E-mails     | fonction `send-emails`, `SITE_URL=https://ra-pilot.pages.dev/budget`               |
| Dépôt       | GitHub `Raoufbensaid/ra-pilot` (anciennement `ra-budget`)                          |

## 4. Vérifications

- **Automatiques** (en local et dans la CI GitHub) : Biome, types des 5 apps et de tous les paquets, tests Vitest des paquets, des e-mails et des scripts, construction du site complet.
- **SQL** sur la vraie base, en transaction annulée : `security.sql`, `pilot/pilot.sql` et les 9 tests `budget/*.sql`, rejoués avant la bascule et de nouveau, tous réussis, le 30/11/2026. Les 28 migrations sont envoyées.
- **Données** : aucune perte ; comptes, dépenses et Teams retrouvés dans le schéma `budget` après la bascule.
- **Navigateur** : portail, Ra Budget sous `/budget`, coquilles, retour vers le portail, pages publiques `/t/` et `/invite/`, en largeur téléphone et ordinateur.
- **Redirections** : `ra-budget.pages.dev/t/<jeton>` mène à `ra-pilot.pages.dev/budget/t/<jeton>` ; `/dashboard` mène à `/budget/dashboard`.
- **Points de vigilance du plan** :
  1. liens profonds sous `/budget` et redirection de l'ancien site : vérifiés en ligne ;
  2. temps réel : tous les abonnements visent le schéma `budget` (discussion, notifications, dépenses, validations) ;
  3. `send-emails` lit la file dans `budget` : en-têtes d'espace, testés ;
  4. session partagée entre le portail et `/budget` : même origine, vérifié dans le navigateur ;
  5. nouveau compte : `pilot.profiles` créé par `handle_new_user`, activation à l'ouverture : test `pilot.sql` et lignes vérifiées en base.

## 5. Non vérifié ou laissé de côté

- Les parcours connectés complets et l'app sur iPhone, que seul Raouf peut essayer avec son compte.
- Devis, Sign et CRM restent des coquilles : chacune aura son propre cahier des charges.
- Organisations multi-utilisateurs, abonnements, import par clé API : hors de ce chantier.
- La première connexion sur `ra-pilot.pages.dev` est à refaire une fois (la session est mémorisée site par site).
