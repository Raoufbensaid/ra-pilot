# Ra Pilot (portail)

- **Code** : `apps/pilot` (`@ra/pilot-app`), schéma mobile `rapilot://`.
- **Web** : https://ra-pilot.pages.dev/ (racine du site).
- **Couleur** : ardoise (`#2A2F3D`).
- **Données** : schéma `pilot` (profils, catalogue, activations).

## Écrans

- **Connexion** : écran commun `@ra/auth` (code par e-mail ou mot de passe).
- **Menu** : fixe à gauche sur grand écran (à partir de 900 px), replié derrière un bouton sur téléphone : Accueil, une entrée par app ouverte, Réglages.
- **Accueil** : bonjour, actions rapides (une par app, déclarées dans `@ra/apps`), grand bloc Ra Budget avec « À traiter » à côté, une tuile par app, puis les apps à activer et à venir.
- **Activer une app** : vérification d'identité (code reçu par e-mail ou mot de passe) ; la base refuse une nouvelle activation sans authentification de moins de 10 minutes (`pilot.activate_app`, erreur `reauth_required`). À l'ouverture d'une app pas encore activée, l'écran « Active Ra … » (`ActivationGate` de `@ra/auth`) fait la même vérification ; les pages publiques n'y passent pas.
- **Page d'une app** (`/apps/<id>`) : bouton pour ouvrir l'app, son action rapide, ses éléments « À traiter » et tous ses chiffres.
  - Résumé de Ra Budget, lu par la passerelle `budget.pilot_summary()` : dépenses du mois, et « À traiter » = invitations de Team en attente + notifications non lues.
  - Ouvrir une app l'active pour le compte (`pilot.activate_app`) puis mène à son chemin web, ou à son adresse mobile.
- **Paramètres (Ra Racine)** : pseudo, apps activées, langue (enregistrée dans l'appareil), adresse e-mail, déconnexion.

## Lancer

```powershell
pnpm --filter @ra/pilot-app web
```

Variable facultative `EXPO_PUBLIC_SITE_URL` : adresse du site pour ouvrir les apps depuis le mobile (par défaut le site en ligne).
