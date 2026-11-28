# Ra Pilot : conception de l'écosystème

- **Date** : 28/11/2026.
- **Demande** : le cahier des charges « Restructuration de Ra Pilot » de Raouf.
- **Statut** : architecture validée par Raouf le 28/11/2026.

## 1. Intention

Ra Budget cesse d'être le projet principal. Il devient une application parmi d'autres dans un écosystème SaaS appelé **Ra Pilot**, qui a :

- une marque ;
- un compte unique par personne ;
- un portail central ;
- des fondations partagées ;
- des applications indépendantes : Ra Budget, Ra Devis, Ra Sign, Ra CRM, puis Facture, Comptabilité, RH, Stock, Planning, Analytics…

L'organisation doit être la même en local et sur GitHub. Ra Budget ne perd rien : ni données, ni comptes, ni pages, ni fonctionnalités.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs :**

- un dépôt unique `ra-pilot` organisé pour plusieurs applications ;
- des paquets communs : design system, connexion, langues, catalogue des apps ;
- une base partagée avec un espace de données par application et des passerelles contrôlées entre elles ;
- le portail Ra Pilot (web et mobile), avec Ra Racine comme espace de paramètres ;
- des coquilles pour Devis, Sign et CRM ;
- des tests automatiques et une mise en ligne automatique.

**Non-objectifs (pour ce chantier) :**

- développer réellement Devis, Sign et CRM : chacune aura son propre cahier des charges ;
- les organisations et entreprises multi-utilisateurs : comptes personnels seulement, à ajouter avant de vendre Devis ou CRM à une entreprise ;
- les abonnements et paiements ;
- les clés API pour importer des comptes : idée de Raouf, mise en attente ;
- l'intégration de services extérieurs.

**Anti-objectifs (ce qui serait un échec même si « ça marche ») :**

- une perte de données ou de comptes ;
- un lien e-mail déjà envoyé qui cesse de marcher ;
- une app capable de lire directement les tables d'une autre ;
- une dépense payante devenue indispensable.

## 3. Contraintes

- **Budget de 0 €** :
  - Supabase gratuit, limité à 2 projets, donc **un seul projet partagé** ;
  - Cloudflare Pages gratuit ;
  - GitHub Actions gratuit et illimité sur un dépôt public ;
  - Brevo gratuit, jusqu'à 300 e-mails par jour.
- **Outillage existant à conserver** : pnpm 10 + Turborepo, Expo SDK 58 / Expo Router, Supabase (Auth, Postgres, Storage, fonctions Edge), Biome, Vitest.
- **Montants** en centimes entiers ; calculs financiers déterministes.
- **Secrets** saisis par Raouf lui-même (clé Brevo, clé Cloudflare, mot de passe de la base).
- **Production** (base, site, GitHub) : l'accord de Raouf avant chaque action. On ne force jamais un `push` et on ne réécrit jamais l'historique.

## 4. Pistes envisagées

| Sujet                | Pistes                                                                                                                                        | Choix                                                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Outil de monorepo    | (a) **pnpm + Turborepo, déjà en place** ; (b) Nx ; (c) dépôts séparés                                                                         | **(a)** : déjà opérationnel, rapide, gratuit. Nx demanderait une migration sans gain réel ; des dépôts séparés casseraient le partage de code. |
| Forme des apps       | (a) **apps séparées + portail** ; (b) une super-app ; (c) web séparé, mobile unique                                                           | **(a)**, choisi par Raouf. Le portail est aussi une app mobile (choix de Raouf).                                                               |
| Base de données      | (a) **un projet, un espace (schéma) par app** ; (b) un projet par app                                                                         | **(a)**, choisi par Raouf : gratuit et compatible avec le compte unique.                                                                       |
| Ra Racine            | (a) **espace Paramètres du portail** ; (b) app séparée                                                                                        | **(a)**, choisi par Raouf.                                                                                                                     |
| Accès aux apps       | (a) **activation libre** ; (b) activation par l'administrateur ; (c) abonnements                                                              | **(a)**, choisi par Raouf. La table d'activation prépare (b) et (c).                                                                           |
| Adresses web         | (a) **un site, un chemin par app** ; (b) domaine personnel ; (c) sites séparés                                                                | **(a)**, choisi par Raouf : connexion partagée à 0 €.                                                                                          |
| GitHub               | renommer `ra-budget` en `ra-pilot` (public), main + une branche par chantier, tests à chaque envoi, mise en ligne automatique à chaque fusion | Choix de Raouf.                                                                                                                                |
| Données de Ra Budget | (a) **déplacées dans l'espace `budget`** ; (b) laissées dans l'espace général                                                                 | **(a)** : recommandation de l'assistant, que Raouf lui a laissée.                                                                              |

## 5. Architecture retenue

### 5.1 Arborescence (identique en local et sur GitHub)

```
ra-pilot/
├── apps/
│   ├── pilot/    Portail (Expo, web + mobile) : tableau de bord, apps, Paramètres (Ra Racine)
│   ├── budget/   Ra Budget (ex-apps/mobile, déplacé sans réécriture)
│   ├── devis/    Coquille
│   ├── sign/     Coquille
│   └── crm/      Coquille
├── packages/
│   ├── shared/   ui/ (@ra/ui), auth/ (@ra/auth), i18n/ (@ra/i18n), apps/ (@ra/apps)
│   └── budget/   core/ parser/ assistant/ insights/ team/ (noms @ra/* inchangés)
├── supabase/     migrations/, functions/, tests/pilot/, tests/budget/, config.toml
├── tooling/      typescript/ (configurations communes), scripts/ (tests SQL, assemblage du site)
├── docs/         architecture.md, apps/, rapport-ra-pilot.md, superpowers/
└── .github/workflows/  ci.yml, deploy.yml
```

Pour ajouter une app, on crée `apps/<app>`, son espace `<app>` dans la base et sa ligne dans le catalogue `@ra/apps`, sans toucher aux autres apps.

### 5.2 Paquets communs

- **`@ra/ui`** : couleurs, thèmes clair et sombre, **couleur d'accent par app** (Budget : `#0E7C66` en clair ; une couleur par app dans le catalogue), composants (`Button`, `Field`, `Notice`), calendrier, confirmation, invitation à se connecter.
- **`@ra/auth`** : client Supabase créé à partir des variables `EXPO_PUBLIC_SUPABASE_*` et de l'espace de l'app, `SessionProvider`, écran de connexion commun (code e-mail et mot de passe), messages d'erreur.
- **`@ra/i18n`** : configuration i18next, textes communs (connexion, profil, erreurs) en français et en anglais. Chaque app ajoute ses propres textes.
- **`@ra/apps`** : catalogue des apps (identifiant, nom, description, icône, couleur, chemin web, schéma mobile, état « disponible » ou « bientôt »).

Chaque app garde ses écrans et sa logique métier. Les paquets communs ne connaissent aucune app en particulier.

### 5.3 Base de données (un seul projet Supabase)

- **`pilot`** : `profiles` (pseudo, langue ; déplacé depuis `public.profiles`), `apps` (catalogue), `user_apps` (activation par compte), et les fonctions `activate_app(app)`, `my_apps()`, `set_display_name`.
- **`budget`** : toutes les tables et fonctions actuelles de Ra Budget, déplacées sans copie. Le budget mensuel passe de `profiles` à `budget.settings`.
- **`crm`, `devis`, `sign`** : créés vides.
- **Règles** :
  - RLS partout ;
  - écritures uniquement par des fonctions `security definer` ;
  - une app n'accède à une autre **que par des passerelles** nommées et autorisées une à une. Première passerelle : `budget.pilot_summary()`, lue par le tableau de bord ;
  - le test `security.sql` vérifie la liste exacte de ce qui est ouvert, schéma par schéma.
- **Méthode de déplacement** (dans une seule migration) :
  - `ALTER TABLE … SET SCHEMA budget` et `ALTER FUNCTION … SET SCHEMA budget`. Les règles d'accès, les déclencheurs et les droits suivent automatiquement ;
  - puis réécriture des corps de fonctions, qui citent `public.` par leur nom, pour qu'ils citent `budget.` (script généré à partir des définitions réelles).
- **API** : les espaces `pilot` et `budget` sont ajoutés aux espaces exposés par l'API. Chaque app crée son client Supabase sur son propre espace par défaut.

### 5.4 Compte unique et adresses

- **Supabase Auth** est déjà commun.
- **Sur le web**, un seul site `ra-pilot.pages.dev` : le portail à la racine, Ra Budget sur `/budget`, Devis sur `/devis`, et ainsi de suite (option `baseUrl` d'Expo Router, sites assemblés à la construction, réécritures dans `_redirects`). La session est partagée, puisque l'origine est la même.
- **Sur mobile**, chaque app se connecte avec le même compte.
- **`ra-budget.pages.dev`** redirige en permanence vers `ra-pilot.pages.dev/budget/…`, liens `/t/` et `/invite/` des e-mails compris.

### 5.5 Portail Ra Pilot

- **Tableau de bord** : les apps activées, chacune avec son résumé (Ra Budget : dépenses du mois, Teams en attente), et les apps disponibles à activer.
- **Ouvrir une app** : un lien vers son chemin sur le web, et son adresse `rabudget://` sur mobile (le site sinon). L'app s'active à la première ouverture.
- **Paramètres (Ra Racine)** : profil et pseudo, apps activées, langue, déconnexion.

### 5.6 Module Team de Ra Budget

Il est déjà complet : les 20 critères sont vérifiés (`docs/team-scenarios.md`). Une seule chose est ajoutée, la **confirmation globale** de la section 8.7 :

- un seul e-mail et un seul lien pour l'invité créancier ;
- une page avec le total attendu et le détail par personne ;
- le bouton « Je confirme avoir reçu la totalité de mon argent » ;
- la confirmation partielle, personne par personne.

Ce lien remplace les liens par remboursement, et un nouveau lien est envoyé tant qu'il reste quelque chose à recevoir.

### 5.7 Tests et mise en ligne

- **`ci.yml`** : à chaque envoi et chaque demande de fusion, il lance Biome, la vérification des types, les tests de calcul, les tests des e-mails et la construction web de toutes les apps.
- **`deploy.yml`** : à chaque fusion dans main, si `ci.yml` passe, il construit et assemble le site, puis le publie sur Cloudflare (projet `ra-pilot`). Il faut les secrets GitHub `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`, créés par Raouf.
- **Les tests SQL** restent lancés depuis le poste de Raouf, car ils ont besoin de la connexion Supabase.

## 6. Plan de migration et retour en arrière

1. **Sauvegardes** (faites le 28/11/2026) :
   - étiquette Git `avant-ra-pilot`, envoyée sur GitHub ;
   - export JSON des 26 tables (comptes compris) dans `D:\Claude Code\Sauvegardes Ra Pilot\2026-11-28` (hors Git). L'export SQL complet demande Docker, absent.
2. **Travail sur la branche `restructure/ra-pilot`**, en lots testés (voir le plan).
3. **Bascule de la base** à un moment calme, annoncée à Raouf : migration, republication immédiate de Ra Budget et redéploiement de `send-emails`.
4. **Fusion dans main** avec l'accord de Raouf, puis renommage du dépôt et du dossier local.
5. **Retour en arrière** :
   - le code revient à l'étiquette `avant-ra-pilot` ;
   - la base revient par une migration inverse (`SET SCHEMA public`) ou à partir de l'export.

## 7. Risques

- **Bascule de la base** : toutes les fonctions sont réécrites, ainsi que la fonction d'envoi et le temps réel. Parade : les 10 tests SQL rejoués après la réécriture, dans une transaction, avant la bascule réelle.
- **Expo et `baseUrl`** : une app servie sous `/budget` doit garder ses routes, ses fichiers et ses liens profonds. À vérifier dès le lot 1, sur une construction locale.
- **Metro et les paquets communs** en code source TypeScript : déjà le cas pour `@ra/*`. Il faut vérifier les dépendances React Native en `peerDependencies`.
- **Quotas gratuits** : Brevo, à 300 e-mails par jour, est la limite la plus proche.

## 8. Laissé à la personne qui développe

- Les noms exacts des fonctions, des fichiers et des composants.
- Les couleurs d'accent des futures apps.
- Le texte des pages « bientôt ».
- Le découpage fin des lots.
- Les détails de l'assemblage du site web.
