# Écosystème Ra Pilot : avancement du chantier

Branche : `feat/ecosysteme` (partie de `feat/pilot-dashboard-layout`, elle-même partie de
`feat/ra-sign-crm`). Rien n'est en production : aucune migration de ce chantier n'est envoyée.

## Méthode

- Pas de projet de test : Raouf a choisi « fais sans ». La base se teste en **répétition** :
  `node tooling/scripts/rehearse-migration.mjs <migrations concaténées> <dossier> <tests…>`,
  puis `pnpm exec supabase db query --remote --yes -f <fichier>` (transaction toujours annulée).
  Les migrations du chantier sont concaténées dans l'ordre (bash `cat`, jamais PowerShell).
- Les écrans se vérifient dans le navigateur sans vraies tables (états vides, erreurs,
  disposition) ; le parcours complet avec données attendra un projet de test ou le feu vert.
- Données des nouvelles apps rattachées à une **organisation** (`pilot.organizations`).
  Budget, Devis, Sign et CRM restent par compte, inchangés.
- IA : aucune API payante. Analyses calculées sur les vraies données (règles déterministes),
  OCR gratuit (Tesseract, comme Ra Budget). Branchement d'une IA externe prévu mais optionnel.

## Espaces et responsabilité des données

| App         | Espace      | Responsable de                                                                        |
| ----------- | ----------- | ------------------------------------------------------------------------------------- |
| Socle       | `pilot`     | organisations, membres, rôles, équipes, invitations, audit, notifications, événements |
| Ra Time     | `timeclock` | pointages, pauses, horaires, feuilles de temps, validations                           |
| Ra Expense  | `expense`   | notes de frais, dépenses, barème kilométrique, politiques                             |
| Ra Stock    | `stock`     | produits, entrepôts, quantités, mouvements, inventaires                               |
| Ra Project  | `project`   | projets, tâches, jalons, dépendances, commentaires, temps passé                       |
| Ra Support  | `support`   | tickets, messages, base de connaissances, SLA, satisfaction                           |
| Ra Planning | `planning`  | plannings, créneaux, disponibilités, échanges                                         |
| Ra RH       | `rh`        | dossiers salariés, contrats, congés, entretiens, formations                           |
| Ra Achats   | `achats`    | fournisseurs, demandes, commandes, réceptions, factures                               |
| Ra Docs     | `docs`      | dossiers, documents, versions, partages, conservation                                 |
| Ra Flow     | `flow`      | workflows, exécutions                                                                 |

## Étapes

- [x] Socle `20261205100000_org_core.sql` + `supabase/tests/pilot/org.sql`
- [x] `@ra/kit` (organisation, coquille, listes, champs, CSV) + générateur `tooling/scripts/new-business-app.mjs <id>`
- [x] Catalogue : 10 apps ajoutées (« bientôt » tant qu'elles ne sont pas livrées)
- [x] **Ra Time** : `20261205110000_time.sql`, `supabase/tests/time/time.sql`, `@ra/time-core`, app `apps/time`
      (Pointer, Feuille de temps, Validations, Équipe, Rapports, Règles). Vérifié dans le navigateur avec
      réponses simulées (pas de tables en production).
- [x] **Ra Planning** : `20261205120000_planning.sql`, `supabase/tests/planning/planning.sql`, `@ra/planning-core`,
      app `apps/planning` (grille semaine / agenda jour-mois, éditeur de créneau, publication, copie de semaine,
      Mon planning + échanges + indisponibilités, Prévu / réalisé avec Ra Time).
- [x] **Ra RH** : `20261205130000_rh.sql`, `supabase/tests/rh/rh.sql`, `@ra/rh-core` (fériés, jours ouvrés),
      app `apps/rh` (tableau de bord, collaborateurs, fiche complète, congés, mon dossier). Congés validés →
      absences dans Ra Time (donc visibles dans Ra Planning).
- [x] **Ra Expense** : `20261205140000_expense.sql`, `supabase/tests/expense/expense.sql`, `@ra/expense-core`
      (lecture assistée des tickets, barème km, plafonds, comptes), app `apps/expense` (notes, dépenses + photo +
      OCR gratuit sur le web, validations, remboursement, tableau de bord, export comptable, politique).
      Passerelle Ra Budget : `expense.my_reimbursements()`. OCR non branché dans l'app native (saisie manuelle).
- [x] **Ra Stock** : `20261205150000_stock.sql` (+ `achats.suppliers`), `supabase/tests/stock/stock.sql`, app `apps/stock`
      (tableau de bord, produits + scan douchette / appareil photo, mouvements, inventaires, sortie depuis un devis
      accepté de Ra Devis).
- [x] **Ra Achats** : `20261205160000_achats.sql`, `supabase/tests/achats/achats.sql`, app `apps/achats` (tableau de
      bord + réassort Ra Stock, demandes + depuis un devis Ra Devis, offres comparées, commandes, réception dans
      Ra Stock, factures rapprochées, fournisseurs, budgets et seuil).
- [x] **Ra Docs** : `20261205170000_docs.sql`, `supabase/tests/docs/docs.sql`, fonction `supabase/functions/docs-share`
      (à déployer avec accord), app `apps/docs` (explorateur, versions, aperçu, partage, conservation, import Ra Sign,
      page publique `/docs/s/<jeton>`).
- `supabase/config.toml` expose les dix nouveaux espaces (à pousser avec `config push`, avec accord).
- [x] **Ra Project** : `20261205180000_project.sql`, `supabase/tests/project/project.sql`, app `apps/project`
      (Kanban, liste, calendrier, Gantt, sous-tâches, jalons, prérequis sans boucle, commentaires, temps passé,
      budget consommé, projet depuis une affaire gagnée de Ra CRM, temps projets comparé au pointage de Ra Time).
- [x] **Ra Support** : `20261205190000_support.sql`, `supabase/tests/support/support.sql`, app `apps/support`
      (boîte de réception, notes internes, classement automatique par règles, règles d'automatisation, délais SLA,
      satisfaction, base de connaissances, réponses types suggérées, page de contact publique `/support/f/<clé>`,
      suivi et discussion `/support/s/<jeton>`, contact Ra CRM, pièces Ra Docs).
- [x] **Ra Flow** : `20261205200000_flow.sql`, `supabase/tests/flow/flow.sql`, app `apps/flow` (éditeur par étapes,
      18 déclencheurs, conditions, notifications, validations, attentes, tâches Ra Project, demandes Ra Support, modèles,
      historique détaillé ; idempotent, sans boucle, jamais bloquant pour l'app d'origine).
- [x] **Ra Analytics** (dans Ra Pilot, menu « Analytics ») : `20261205210000_analytics.sql` (passerelle
      `pilot.analytics`, managers seulement), `supabase/tests/pilot/analytics.sql`, paquet `@ra/analytics`
      (comparaison de périodes, points à retenir et questions-réponses par règles, export CSV), remboursements
      Ra Expense de la personne, reprise des attentes Ra Flow à l'ouverture.

## Vérifier un écran sans tables

Construire le site (`EXPO_PUBLIC_SITE_URL=http://localhost:8788 pnpm build:site`), **redémarrer**
le serveur `site-local` (il lit `_redirects` au démarrage), ouvrir `/<app>/`, remplacer
`window.fetch` pour répondre aux appels `/rest/v1/rpc/<fonction>` avec des données d'exemple,
puis cliquer « Réessayer » sur l'écran d'accès.

## Limites connues

- Ra Time : un pointage de nuit qui passe minuit compte sur deux jours.
