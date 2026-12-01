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

| App | Espace | Responsable de |
| --- | --- | --- |
| Socle | `pilot` | organisations, membres, rôles, équipes, invitations, audit, notifications, événements |
| Ra Time | `timeclock` | pointages, pauses, horaires, feuilles de temps, validations |
| Ra Expense | `expense` | notes de frais, dépenses, barème kilométrique, politiques |
| Ra Stock | `stock` | produits, entrepôts, quantités, mouvements, inventaires |
| Ra Project | `project` | projets, tâches, jalons, dépendances, commentaires, temps passé |
| Ra Support | `support` | tickets, messages, base de connaissances, SLA, satisfaction |
| Ra Planning | `planning` | plannings, créneaux, disponibilités, échanges |
| Ra RH | `rh` | dossiers salariés, contrats, congés, entretiens, formations |
| Ra Achats | `achats` | fournisseurs, demandes, commandes, réceptions, factures |
| Ra Docs | `docs` | dossiers, documents, versions, partages, conservation |
| Ra Flow | `flow` | workflows, exécutions |

## Étapes

- [x] Socle `20261205100000_org_core.sql` + `supabase/tests/pilot/org.sql`
