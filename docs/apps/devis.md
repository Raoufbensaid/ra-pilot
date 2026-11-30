# Ra Devis

- **Code** : `apps/devis` (`@ra/devis-app`), générée par `tooling/scripts/new-app.mjs`.
- **Web** : https://ra-pilot.pages.dev/devis/
- **Couleur** : miel (#FFE3A3).
- **Données** : schéma `devis`, créé vide.
- **État** : coquille. L'app sert à créer et envoyer des devis ; elle aura son propre cahier des charges.

## Ce que fait la coquille

- connexion avec le compte Ra Pilot ;
- activation de l'app pour le compte à l'ouverture ;
- page « arrive bientôt » avec la description de l'app ;
- bouton « Retour à Ra Pilot » et déconnexion.

## Pour la développer

1. Écrire son cahier des charges et sa conception.
2. Créer ses tables et fonctions dans le schéma `devis` par une nouvelle migration, avec RLS et fonctions `security definer`, et les ajouter à `supabase/tests/security.sql`.
3. Passer son statut à `"available"` dans `@ra/apps`.
4. Si le portail doit afficher un résumé, créer une passerelle `devis.pilot_summary()`.
