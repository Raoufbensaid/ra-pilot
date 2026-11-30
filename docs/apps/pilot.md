# Ra Pilot (portail)

- **Code** : `apps/pilot` (`@ra/pilot-app`), schéma mobile `rapilot://`.
- **Web** : https://ra-pilot.pages.dev/ (racine du site).
- **Couleur** : ardoise (`#2A2F3D`).
- **Données** : schéma `pilot` (profils, catalogue, activations).

## Écrans

- **Connexion** : écran commun `@ra/auth` (code par e-mail ou mot de passe).
- **Accueil** : les apps activées avec leur résumé, les apps à activer, les apps à venir.
  - Résumé de Ra Budget, lu par la passerelle `budget.pilot_summary()` : dépenses du mois, et « À traiter » = invitations de Team en attente + notifications non lues.
  - Ouvrir une app l'active pour le compte (`pilot.activate_app`) puis mène à son chemin web, ou à son adresse mobile.
- **Paramètres (Ra Racine)** : pseudo, apps activées, langue (enregistrée dans l'appareil), adresse e-mail, déconnexion.

## Lancer

```powershell
pnpm --filter @ra/pilot-app web
```

Variable facultative `EXPO_PUBLIC_SITE_URL` : adresse du site pour ouvrir les apps depuis le mobile (par défaut le site en ligne).
