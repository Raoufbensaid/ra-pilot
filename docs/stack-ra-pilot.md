# Ra Pilot : fiche projet pour CV et portfolio

> Document à transmettre à une autre discussion Claude Code pour ajouter le projet au CV et au portfolio de Raouf Bensaid.
> Tout ce qui est écrit ici est vérifiable dans le dépôt (état au 29 novembre 2026).

## En une phrase

**Ra Pilot** est un écosystème de SaaS : un compte unique, un portail central et plusieurs applications indépendantes qui partagent les mêmes fondations. La première est **Ra Budget**, déjà en ligne. Ra Devis, Ra Sign et Ra CRM sont prévues, puis Facture, Comptabilité, RH, Stock, Planning et Analytics.

## Rôle de Raouf

- Porteur du projet, concepteur produit et chef de projet.
- Il a défini les besoins, les règles métier, le parcours des utilisateurs, l'architecture cible et les règles de sécurité.
- Il a validé chaque étape et chaque mise en production.
- **Le développement a été réalisé avec Claude Code**, un assistant de programmation IA d'Anthropic, sous la direction de Raouf.
- Contrainte fixée par Raouf : **budget de 0 €**, avec uniquement des outils gratuits ou open source, et aucune API payante indispensable.

> Conseil pour le CV : présenter le projet honnêtement, comme un produit conçu et piloté par Raouf et développé avec l'aide de l'IA. Par exemple : « Conception et pilotage d'un écosystème SaaS, développé avec Claude Code ».

## Liens

- Application en ligne : https://ra-budget.pages.dev/budget
- Code source, public : https://github.com/Raoufbensaid/ra-budget (il sera renommé `ra-pilot`)

---

## Ra Budget : fonctionnalités

- **Compte et connexion**, avec confirmation par e-mail.
- **Tableau de bord** : budget mensuel, dépenses par catégorie, synthèse du mois.
- **Saisie d'achats en langage naturel**, à l'écrit ou à la voix (« 3 baguettes à 1,20 € »). L'analyseur est 100 % déterministe : pas d'IA, aucun appel réseau.
- **Lecture des tickets de caisse (OCR)** avec Tesseract.js. Elle tourne sur l'appareil, dans un cadre isolé, et la photo n'est envoyée à aucun service.
- **Module Team**, pour les dépenses partagées comme une colocation ou un voyage :
  - membres inscrits et invités sans compte ;
  - dépenses partagées, avec validation par chaque membre ;
  - messagerie de groupe en temps réel ;
  - bilan de fin de Team : qui doit quoi à qui, avec un minimum de remboursements ;
  - déclaration et confirmation des remboursements, même partiels ;
  - **liens d'action sécurisés par e-mail** pour les invités sans compte : valider une dépense, valider le bilan, confirmer d'un coup tout l'argent reçu.
- **Notifications** dans l'application, en temps réel, et par e-mail.
- **Deux langues**, français et anglais. Thème clair et sombre.
- **Multi-plateforme** : web, iPhone et Android à partir du même code.

## Architecture

- **Monorepo** : plusieurs applications et paquets partagés dans un seul dépôt.
  - `apps/` contient les applications (Ra Budget, puis le portail et les autres apps).
  - `packages/shared/` contient ce qui est commun :
    - le design system (`ui`) ;
    - la connexion et le compte unique (`auth`) ;
    - les langues (`i18n`) ;
    - le catalogue des apps (`apps`).
  - `packages/budget/` contient la logique métier de Ra Budget, testée à part :
    - `core` : les modèles de données ;
    - `parser` : la lecture des phrases d'achat ;
    - `insights` : les statistiques ;
    - `team` : les partages, les soldes et les remboursements ;
    - `assistant`.
- **Une seule base de données, un espace (schéma) par application** :
  - le schéma `pilot` contient le compte commun, la liste des apps et les apps activées par personne ;
  - le schéma `budget` contient toutes les données de Ra Budget.
- **Isolation entre applications** : une app ne peut pas lire les données d'une autre. Les passerelles sont contrôlées.
- **Sécurité au niveau de chaque ligne** (Row Level Security PostgreSQL) : chaque personne ne voit que ses propres données.
- **Logique métier sensible côté base**, dans des fonctions SQL : soldes, bilan, jetons à usage unique, journal d'audit, file d'envoi des e-mails.
- **Migration sans interruption** : Ra Budget est passé de l'ancienne structure à la nouvelle sans perte de données ni de comptes.
  - Une sauvegarde a été faite avant.
  - La migration a été répétée sur la vraie base, dans des transactions annulées.
  - Les anciennes adresses redirigent vers les nouvelles, pour que les liens déjà envoyés par e-mail continuent de marcher.

---

## Outils, langages et services

### Langages

| Langage                        | Usage                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| **TypeScript**                 | Toute l'application, les paquets partagés et les fonctions serveur                    |
| **SQL (PostgreSQL, PL/pgSQL)** | Tables, règles de sécurité (RLS), fonctions métier, déclencheurs, migrations et tests |
| **JavaScript (Node.js)**       | Scripts d'outillage : assemblage du site, répétition des migrations                   |
| **HTML / CSS**                 | Modèles d'e-mails, page web de l'OCR                                                  |

### Front-end (web et mobile)

| Outil                                                      | Usage                                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **React 19**                                               | Interface                                                                                        |
| **React Native 0.88** et **React Native Web**              | Une seule base de code pour le web, iOS et Android                                               |
| **Expo SDK 58**                                            | Construction et outils mobiles, export web                                                       |
| **Expo Router**                                            | Navigation par fichiers, liens profonds                                                          |
| **TanStack Query (React Query)**                           | Chargement, cache et synchronisation des données                                                 |
| **i18next / react-i18next**                                | Traductions français et anglais                                                                  |
| **Zod**                                                    | Validation des données                                                                           |
| **React Native Reanimated, Gesture Handler, Screens, SVG** | Animations, gestes, écrans natifs, graphiques                                                    |
| **Lucide**                                                 | Icônes                                                                                           |
| **Tesseract.js** (open source)                             | Lecture des tickets de caisse (OCR) sur l'appareil, chargée avec une empreinte de contrôle (SRI) |

### Back-end et données

| Service ou outil                     | Usage                                                                            |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| **Supabase** (offre gratuite)        | Plateforme back-end                                                              |
| ↳ **PostgreSQL**                     | Base de données, avec un schéma par application                                  |
| ↳ **Supabase Auth**                  | Comptes, connexion, confirmation par e-mail                                      |
| ↳ **Supabase Realtime**              | Messagerie, notifications et dépenses en temps réel                              |
| ↳ **Supabase Edge Functions** (Deno) | Fonction d'envoi des e-mails                                                     |
| ↳ **pg_net**                         | Appel de la fonction e-mail depuis la base                                       |
| ↳ **Supabase CLI**                   | Migrations, tests sur la base distante, déploiement des fonctions, configuration |
| **Brevo** (offre gratuite)           | Envoi des e-mails (SMTP et e-mails transactionnels)                              |

### Hébergement et mise en ligne

| Service                               | Usage                                                                                                     |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Cloudflare Pages** (offre gratuite) | Hébergement du site web, avec redirections et routes par application (`/budget`, puis `/devis`, `/sign`…) |
| **Wrangler** (CLI Cloudflare)         | Publication du site                                                                                       |
| **GitHub**                            | Dépôt public, historique, travail par branches                                                            |
| **GitHub Actions**                    | Prévu au lot 10 : tests automatiques et mise en ligne automatique                                         |

### Qualité, tests et outillage

| Outil                 | Usage                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **pnpm** (workspaces) | Gestion des paquets du monorepo                                                                                                                   |
| **Turborepo**         | Lancement des tâches (tests, types, construction) sur tout le monorepo, avec cache                                                                |
| **Vitest**            | Tests unitaires : logique métier, modèles d'e-mails, outillage                                                                                    |
| **Tests SQL**         | 11 suites de scénarios exécutées sur la vraie base, chacune dans une transaction annulée : sécurité, Team, bilan, remboursements, liens d'action… |
| **Biome**             | Mise en forme et vérification du code                                                                                                             |
| **TypeScript (tsc)**  | Vérification des types                                                                                                                            |
| **Git**               | Branches dédiées, commits par étape, possibilité de retour en arrière                                                                             |

### Méthode de travail

- **Développement assisté par IA** avec **Claude Code** (Anthropic).
- **Spécification puis plan** : un document de conception, puis un plan découpé en 11 lots.
- **Développement piloté par les tests (TDD)** : chaque test est d'abord vu en échec, puis en réussite.
- **Production protégée** :
  - une sauvegarde avant chaque changement important ;
  - une répétition sur la base réelle, sans rien enregistrer ;
  - une validation explicite avant chaque mise en ligne ;
  - aucun secret dans le code.
- **Vérification dans un vrai navigateur** après chaque changement d'interface.

---

## Compétences à mettre en avant

- **Conception produit SaaS** : vision d'écosystème, découpage en applications, compte unique et portail.
- **Architecture logicielle** : monorepo, paquets partagés, isolation des données par application.
- **Sécurité des données** : Row Level Security, jetons à usage unique et liens expirants, aucun secret exposé, OCR isolé sans envoi de photo.
- **Base de données** : PostgreSQL, migrations en production sans perte, tests SQL.
- **Développement multi-plateforme** : web, iOS et Android avec React Native et Expo.
- **DevOps sans budget** : Supabase, Cloudflare Pages et Brevo en offres gratuites, déploiement en ligne de commande, intégration continue prévue.
- **Gestion de projet** : spécification, plan en lots, validation étape par étape, retour en arrière toujours possible.
- **Pilotage d'un assistant IA de développement** : Claude Code.

## Avancement (29 novembre 2026)

- ✅ **Ra Budget** en ligne, avec le module Team complet.
- ✅ Restructuration en écosystème : monorepo, paquets partagés, base à deux espaces (`pilot` et `budget`). La bascule en production est faite.
- 🟡 Confirmation globale de l'argent reçu pour les invités : prête, pas encore en production.
- ⏳ À venir :
  - le portail Ra Pilot ;
  - les coquilles Ra Devis, Ra Sign et Ra CRM ;
  - l'intégration et le déploiement continus (GitHub Actions) ;
  - le renommage du dépôt en `ra-pilot`.
