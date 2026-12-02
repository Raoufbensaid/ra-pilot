# Rapport final : écosystème Ra Pilot

Branche : `feat/ecosysteme`. Rien n'a été envoyé en production pendant ce travail : aucune migration,
aucun `config push`, aucun déploiement, aucun `git push`. La seule action de production de la session
reste celle que tu avais validée avant la mission : la ré-authentification à l'activation d'une app
(`20261204100000_pilot_activation_reauth.sql`).

## 1. Ce qui est construit

Chaque app a son espace dans la base, ses tests SQL, sa logique testée en TypeScript, ses écrans web
(et téléphone via Expo), son icône, sa place sur le site et dans le catalogue de Ra Pilot.

| App                                                  | Ce qu'elle fait                                                                                                                                                                                                |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Socle commun**                                     | organisations, rôles (membre, manager, admin), équipes, invitations, journal d'audit en ajout seul, notifications, bus d'événements                                                                            |
| **Ra Time**                                          | pointage (arrivée, pause, départ), corrections, horaires, absences, feuilles de la semaine envoyées puis validées, heures sup., rapports, réglages                                                             |
| **Ra Planning**                                      | planning en grille ou agenda, copie de semaine, publication, indisponibilités, échanges de créneaux, comparaison prévu / pointé (Ra Time)                                                                      |
| **Ra RH**                                            | fiches salariés (champs sensibles filtrés), contrats, soldes et demandes de congés (jours fériés français), entretiens, compétences, formations, tâches d'arrivée et de départ                                 |
| **Ra Expense**                                       | notes de frais, lecture des tickets sur le web (OCR gratuit Tesseract), kilomètres calculés par la base, plafonds, validation par le manager RH, remboursement, export comptable CSV                           |
| **Ra Stock**                                         | entrepôts, produits, mouvements (coût moyen pondéré), alertes de stock bas, inventaires, lecture de codes-barres, consommation des devis acceptés                                                              |
| **Ra Achats**                                        | fournisseurs, demandes d'achat avec seuil de validation, offres comparées, bons de commande, réception (entrée en stock), factures avec rapprochement, budgets, réassort proposé                               |
| **Ra Docs**                                          | dossiers, documents, versions, aperçu, visibilité, durée de conservation, liens de partage limités (fonction `docs-share`), import des PDF signés de Ra Sign                                                   |
| **Ra Project**                                       | projets, Kanban, liste, calendrier, Gantt, sous-tâches, jalons, prérequis sans boucle, commentaires, temps passé, budget consommé, rapports                                                                    |
| **Ra Support**                                       | boîte de réception, notes internes, classement automatique, règles, délais de réponse (SLA), satisfaction, base de connaissances, réponses types suggérées, page de contact publique et suivi client en direct |
| **Ra Flow**                                          | automatisations : 18 déclencheurs, conditions, notifications, validations, attentes, création de tâches et de demandes, modèles, historique détaillé                                                           |
| **Ra Analytics** (dans Ra Pilot, menu « Analytics ») | chiffres de toutes les apps comparés à la période précédente, points à retenir, questions-réponses sur tes chiffres, export CSV, tes remboursements Ra Expense                                                 |

### L'« IA » sans coût

Rien ne dépend d'une API payante. Le classement des demandes, les suggestions d'articles et de réponses,
les points à retenir et les réponses aux questions d'Analytics sont des règles lisibles, testées, qui ne
s'appuient que sur tes vraies données. Quand une donnée manque, l'app le dit au lieu d'inventer.

## 2. Liens entre les apps

Chaque app reste dans son espace ; elles ne se parlent que par des passerelles nommées.

- Planning ↔ Time : planning prévu comparé aux heures pointées.
- RH → Time et Planning : les congés acceptés deviennent des absences.
- Expense ↔ RH : la note part au manager de la fiche RH ; Expense → Ra Pilot : tes remboursements.
- Stock ↔ Achats : la réception d'une commande entre en stock ; le stock bas propose un réassort.
- Stock et Achats ↔ Devis : les devis acceptés se consomment ou deviennent une demande d'achat.
- Project ↔ CRM : un projet se crée depuis une affaire gagnée ; Project ↔ Time : temps projet / temps pointé.
- Support ↔ CRM : le demandeur s'ajoute à ton carnet ; Support et Project ↔ Docs : pièces rattachées.
- Docs ↔ Sign : import des documents signés.
- Flow ↔ toutes : toute app publie ses événements, Ra Flow peut y réagir.
- Toutes → Analytics : comptage des événements et tableaux de bord de chaque app.

Limite assumée : Ra Budget est personnel (pas d'organisation). Les liens Project ↔ Budget et
Achats ↔ Budget passent donc par Analytics, pas par une écriture dans Ra Budget.

## 3. Tests passés

| Vérification                                                                                                   | Résultat                                                                                  |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Tests SQL : 28 fichiers (anciens et nouveaux), sur les 12 nouvelles migrations répétées ensemble puis annulées | 28 / 28                                                                                   |
| `security.sql` : liste exacte des fonctions ouvertes, schéma par schéma                                        | réussi                                                                                    |
| Tests unitaires (`pnpm test`, 42 tâches)                                                                       | 310 tests réussis                                                                         |
| `pnpm test:emails` / `pnpm test:tooling`                                                                       | 14 / 14 et 25 / 25                                                                        |
| `pnpm typecheck` (36 paquets)                                                                                  | réussi                                                                                    |
| `biome ci` sur une copie en fins de ligne LF (comme la CI)                                                     | réussi (3 avertissements déjà connus de `@ra/parser`)                                     |
| Construction du site complet (15 apps)                                                                         | réussie                                                                                   |
| Navigateur, avec réponses simulées                                                                             | Project, Support (y compris pages publiques), Flow, Analytics ; Time et Planning plus tôt |
| Non-régression sur les vraies données                                                                          | Budget, Devis, Sign, CRM s'ouvrent normalement                                            |

Les tests ont trouvé et fait corriger trois vrais problèmes :

1. Ra Project : une tâche sans personne assignée laissait n'importe quel membre changer son statut
   (comparaison avec une valeur vide). Corrigé.
2. Ra Project : un membre pouvait saisir du temps sur n'importe quelle tâche (relevé par la revue de
   sécurité automatique). Désormais réservé au responsable, aux managers et à la personne assignée.
3. Site : Cloudflare Pages n'applique que 100 règles de redirection. Avec 14 apps il en fallait 170 et
   les pages des dernières apps auraient été introuvables au rechargement. Chaque page est maintenant un
   vrai fichier ; il ne reste que 36 règles.

## 4. Ce qui demande ton accord ou ton action

Dans cet ordre, avec ton accord à chaque étape :

1. **Relire et fusionner la branche** `feat/ecosysteme` (elle contient aussi Ra Sign, Ra CRM et le nouveau
   tableau de bord, pas encore fusionnés).
2. **Envoyer les 12 migrations** (`20261205100000` à `20261205210000`) : d'abord
   `pnpm exec supabase db push --remote --dry-run`, puis l'envoi réel.
3. **`config push`** pour exposer les 10 nouveaux espaces à l'API (`supabase/config.toml`), après
   `supabase config diff` pour garder les réglages d'authentification et de stockage en ligne.
4. **Déployer la fonction `docs-share`** (liens de partage de Ra Docs) :
   `pnpm exec supabase functions deploy docs-share --no-verify-jwt --use-api --yes`. Aucun secret à saisir.
5. **Publier le site** (automatique à la fusion dans `main` si la CI passe).

Aucune clé ni aucun mot de passe n'est nécessaire de ma part.

## 5. Limites connues

- Lecture des tickets (OCR) et choix de fichiers : web seulement pour l'instant, pas encore sur téléphone.
- Ra Time : un service de nuit qui passe minuit compte sur deux jours.
- Ra Support : pas d'e-mail automatique au client (cela utiliserait Brevo) ; le client suit sa demande par
  son lien. Le canal « e-mail entrant » n'est pas branché.
- Ra Flow : sans tâche planifiée, les attentes reprennent à chaque événement de l'organisation et à
  l'ouverture de Ra Flow ou d'Analytics. Pour une reprise à la minute, on pourra activer `pg_cron`
  (gratuit chez Supabase) plus tard, avec ton accord.
- Ra Flow ne fait pas d'appels vers l'extérieur (webhooks), volontairement, pour la sécurité.
- Les écrans de RH, Expense, Stock, Achats et Docs ont été vérifiés par les tests et le typage, et se
  chargent sur le site, mais pas parcourus un par un dans le navigateur avec des données simulées.
- La revue de sécurité automatique du commit de base de Ra Docs n'a pas pu se terminer (limite du service,
  erreur 429) ; les tests SQL de Ra Docs, eux, passent.
- Organisations multi-utilisateurs : prêtes côté base, mais l'invitation par e-mail reste à brancher sur
  l'envoi d'e-mails (même remarque que pour Ra Support).
