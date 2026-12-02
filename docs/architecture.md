# Architecture de Ra Pilot

Conception complète : [superpowers/specs/2026-11-28-ra-pilot-design.md](superpowers/specs/2026-11-28-ra-pilot-design.md). Charte graphique : [superpowers/specs/2026-11-29-charte-portfolio-design.md](superpowers/specs/2026-11-29-charte-portfolio-design.md).

## 1. Vue d'ensemble

```
                    ra-pilot.pages.dev (Cloudflare Pages, un seul site)
   /            /budget          /devis         /sign          /crm
 Ra Pilot      Ra Budget        Ra Devis       Ra Sign        Ra CRM
 (portail)
     \             |               |              |             /
      +------------+---- @ra/ui, @ra/auth, @ra/i18n, @ra/apps ---+
                                   |
                    Supabase (un projet, un compte par personne)
        schéma pilot  |  budget  |  devis  |  sign  |  crm
                                   |
                    fonction send-emails  ->  API Brevo
```

- **Un seul compte** : Supabase Auth est commun. Sur le web, toutes les apps sont sur la même origine, donc la session est partagée : connecté sur le portail, on l'est aussi sur `/budget`.
- **Un seul site** : chaque app Expo est construite avec `experiments.baseUrl` (`/budget`, `/devis`…), puis `tooling/scripts/assemble-site.mjs` regroupe tout dans `dist-site/` et écrit `_redirects` (pages profondes, anciennes adresses).
- **Sur mobile**, chaque app est une app Expo distincte (schémas `rapilot://`, `rabudget://`…) qui se connecte avec le même compte.

## 2. Code

| Dossier                | Contenu                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `apps/pilot`           | Portail : menu à gauche, accueil (actions rapides, Budget, À traiter, tuiles), une page par app, Paramètres « Ra Racine » |
| `apps/budget`          | Ra Budget : Ajouter, Bilan, Teams, Historique, Profil ; pages publiques `/t/<jeton>` et `/invite/<jeton>`                 |
| `apps/devis`           | Ra Devis : devis, clients, entreprise ; page publique `/q/<jeton>`                                                        |
| `apps/sign`            | Ra Sign : demandes de signature d'un PDF ; page publique de signature `/s/<jeton>`                                        |
| `apps/crm`             | Ra CRM : Aujourd'hui (tâches), contacts avec journal, affaires (pipeline)                                                 |
| `packages/shared/ui`   | Charte : palette claire, une couleur par app, Space Grotesk, ombres « touche », composants (`Button`, `Card`, `Field`…)   |
| `packages/shared/auth` | Client Supabase par schéma, `SessionProvider`, écran de connexion commun, `useActivateApp`                                |
| `packages/shared/i18n` | i18next, textes communs en français et en anglais                                                                         |
| `packages/shared/apps` | Catalogue des apps (nom, couleur, chemin web, schéma mobile, « disponible » ou « bientôt »), `groupApps`                  |
| `packages/budget/*`    | Logique pure de Ra Budget, sans réseau, testée : `core`, `parser`, `assistant`, `insights`, `team`                        |
| `packages/<app>/core`  | Logique pure de Ra Devis, Ra Sign et Ra CRM, testée                                                                       |

Règle : les paquets `shared` ne connaissent aucune app en particulier ; une app ne dépend jamais du code d'une autre app.

## 3. Données

Un seul projet Supabase (offre gratuite), avec **un schéma par app** :

- **`pilot`** : `profiles` (pseudo, langue), `apps` (catalogue), `user_apps` (activation par compte) ; fonctions `my_apps()`, `activate_app(app)`, `set_display_name`.
- **`budget`** : toutes les tables et fonctions de Ra Budget (dépenses, Teams, tickets, liens e-mail, file `email_outbox`, `audit_logs`…).
- **`devis`** : entreprise, clients, devis et leurs lignes, liens publics de réponse.
- **`sign`** : demandes de signature et liens publics ; les PDF sont dans le bucket privé `sign-documents` (un dossier par compte).
- **`crm`** : contacts, journal, tâches, affaires.

Règles de sécurité :

- RLS sur toutes les tables ; les clients ne font que lire.
- Toutes les écritures passent par des fonctions `security definer` avec `search_path = ''`, qui vérifient les droits.
- **Une app ne lit jamais directement les tables d'une autre.** Elle passe par une passerelle nommée et autorisée une à une. Passerelles actuelles, toutes lues par le portail : `budget.pilot_summary()`, `budget.pilot_dashboard()`, `devis.pilot_dashboard()`, `sign.pilot_dashboard()` et `crm.pilot_dashboard()` ; chacune ne rend que les données de la personne connectée.
- `supabase/tests/security.sql` fige la liste exacte des fonctions ouvertes, schéma par schéma : toute nouvelle ouverture doit y être ajoutée volontairement.
- Une migration déjà envoyée ne se modifie jamais : on en ajoute une nouvelle.

## 4. E-mails

Les déclencheurs remplissent `budget.email_outbox`, puis `pg_net` appelle la fonction `send-emails`. Elle lit la file dans le schéma `budget` (en-têtes `Accept-Profile` et `Content-Profile`), met en forme avec `supabase/functions/_shared/email-templates.ts` et envoie par l'API Brevo. Les liens pointent vers le secret `SITE_URL` (`https://ra-pilot.pages.dev/budget`).

## 5. Tests et mise en ligne

- **CI** (`.github/workflows/ci.yml`), à chaque envoi : `biome ci`, types et tests de toutes les apps et paquets, tests des e-mails et des scripts, construction du site.
- **Publication** (`.github/workflows/deploy.yml`) : après une CI réussie sur `main`, construction puis `wrangler pages deploy` vers le projet `ra-pilot`.
- **Tests SQL** : lancés à la main, car ils ont besoin de la connexion à la base. Pour une nouvelle migration, `tooling/scripts/rehearse-migration.mjs` la rejoue avec chaque test dans une transaction annulée avant l'envoi réel.
- **Ancien site** : le projet Cloudflare `ra-budget` ne sert plus qu'une redirection 301 (`tooling/redirect-ra-budget`).
