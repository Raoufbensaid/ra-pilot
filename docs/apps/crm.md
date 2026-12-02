# Ra CRM

- **Code** : `apps/crm` (`@ra/crm-app`), logique pure dans `packages/crm/core` (`@ra/crm-core`).
- **Web** : https://ra-pilot.pages.dev/crm/
- **Couleur** : argile (#FFB59C).
- **Données** : schéma `crm` (`contacts`, `activities`, `tasks`, `deals`), migration `20261203100000_crm.sql`, test `supabase/tests/crm/crm.sql`.
- **Conception** : [../superpowers/specs/2026-12-01-ra-sign-crm-design.md](../superpowers/specs/2026-12-01-ra-sign-crm-design.md).

## Ce que fait l'app

- **Aujourd'hui** : pipeline ouvert, gagné ce mois, tâches en retard, du jour, à venir et faites récemment (case à cocher).
- **Contacts** : recherche, filtre par statut (prospect, client, inactif), fiche avec coordonnées, notes, tâches, affaires et journal (appel, e-mail, rendez-vous, note).
- **Affaires** : pipeline par étape (nouveau, proposition, négociation, gagné, perdu) avec le total de chaque étape.
- **Ra Pilot** : `crm.pilot_dashboard()` donne les tâches à faire (« À traiter ») et les chiffres de la section Ra CRM.

## Règles

- Montants en centimes entiers.
- Une affaire gagnée ou perdue reçoit sa date de clôture ; elle s'efface si l'affaire se rouvre.
- Une affaire gagnée fait passer son contact au statut « client ».
