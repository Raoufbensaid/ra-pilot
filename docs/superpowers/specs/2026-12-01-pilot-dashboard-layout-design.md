# Nouvelle disposition du tableau de bord de Ra Pilot

## Intention

Raouf n'aime pas la disposition actuelle : une seule colonne étroite où tout
s'empile (Ra Budget prend presque tout, les autres apps et les raccourcis sont
tout en bas). Il a montré une vidéo d'un tableau de bord d'administration :
menu fixe à gauche, accueil sur toute la largeur, actions rapides, grand bloc
avec une colonne à droite, rangée de tuiles. Il veut **cette disposition**,
mais **avec son style clair** (charte du portfolio, une couleur par app).

## Approches

- **A. Le menu ouvre directement l'app.** Simple, mais l'accueil doit tout
  contenir et chaque clic fait quitter Ra Pilot.
- **B. Chaque app a sa page dans Ra Pilot** (choisi par Raouf). L'accueil reste
  court ; le détail de chaque app (courbe, catégories, chiffres) passe dans sa
  page, avec un bouton pour ouvrir l'app complète.

## Ce qui a été décidé avec Raouf

Maquette validée (« c'est très très bien ») :

- **Menu à gauche** : Ra Pilot, Accueil, « Mes apps » (une entrée par app
  ouverte, à sa couleur), Réglages et le compte en bas. Sur téléphone, il se
  replie derrière un bouton menu.
- **Accueil** : date et bonjour ; une rangée d'**actions rapides** (Ajouter une
  dépense, Nouveau devis, Faire signer, Nouveau contact) ; un **grand bloc Ra
  Budget** (dépensé ce mois, budget restant, courbe sur 6 mois) avec **« À
  traiter » à droite** ; une **tuile par app** avec son chiffre clé. Sur
  téléphone, les blocs passent l'un sous l'autre.
- **Page d'une app** (`/apps/<id>`) : en-tête de l'app, bouton « Ouvrir Ra … »,
  son action rapide, ses éléments « À traiter » et tout son détail actuel.

## Contraintes

- Thème clair seul, Space Grotesk, ombres « touche », `Text` de `@ra/ui`.
- Aucune donnée nouvelle : on range ce qui existe (`pilot_summary`,
  `pilot_dashboard` de chaque app). Pas de migration.
- Les adresses `/budget`, `/devis`, `/sign`, `/crm` appartiennent aux apps : les
  pages d'app du portail vivent sous `/apps/…`.
- Une app en panne ne cache pas les autres (comportement actuel gardé).

## Choix laissés au constructeur (faits par Claude)

- Largeur à partir de laquelle le menu reste ouvert : 900 px.
- Actions rapides déclarées dans le catalogue `@ra/apps` (chemin et libellé),
  pour que le portail et les tests les partagent.
- Sans Ra Budget, « À traiter » prend toute la largeur du grand bloc.
- Les apps à activer et les apps à venir restent en bas de l'accueil.
