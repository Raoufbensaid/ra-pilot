# Ra Budget

- **Code** : `apps/budget` (`@ra/budget-app`), schéma mobile `rabudget://`.
- **Web** : https://ra-pilot.pages.dev/budget/
- **Couleur** : menthe (`#BDEBDC`, tranche `#86D3BA`, encre `#0B6B52`).
- **Données** : schéma `budget`. Logique pure dans `packages/budget/*`.

## Fonctionnalités

- **Ajouter** : saisie en parlant ou en écrivant (« une baguette à 1,20 chez Paul »), assistant déterministe sans IA (`@ra/parser`, `@ra/assistant`). Mode sans compte possible, sans enregistrement.
- **Bilan** : total du mois, comparaison, catégories, tendance sur 6 mois, budget mensuel ; inclut ta part des dépenses de Team validées (`@ra/insights`).
- **Teams** : dépenses partagées, tickets lus par Tesseract, validations par version, discussion en temps réel, clôture, virements calculés, confirmations de réception (aussi par lien e-mail, et confirmation globale pour un invité créancier). Les 20 critères du cahier des charges : [../team-scenarios.md](../team-scenarios.md).
- **Historique** : dépenses par jour.
- **Profil** : compte, pseudo, mot de passe, retour à Ra Pilot, déconnexion.
- **Pages publiques** : `/budget/t/<jeton>` et `/budget/invite/<jeton>` pour les invités sans compte (jeton à usage unique, 7 jours, seule l'empreinte est stockée).

Montants toujours en centimes entiers.

## Tests

- `pnpm test` : paquets `@ra/core`, `@ra/parser`, `@ra/assistant`, `@ra/insights`, `@ra/team`.
- SQL : `supabase/tests/budget/*.sql`, plus `supabase/tests/security.sql`.
- E-mails : `pnpm test:emails`.
