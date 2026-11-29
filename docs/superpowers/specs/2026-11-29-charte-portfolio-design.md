# Ra Pilot au style du portfolio : conception

> Document validé avec Raouf le 29 novembre 2026. Il s'appuie sur la charte « Abderraouf Bensaid », publiée en artefact Design System (`project/README.md` et `project/tokens.json`). Les valeurs ci-dessous en sont recopiées telles quelles.

## 1. Intention

Raouf veut qu'en passant de son portfolio (raouf-bensaid.vercel.app) à Ra Pilot, on reconnaisse **la même marque et le même auteur**, et que l'ensemble soit beau et cohérent. Ra Budget, et toutes les apps Ra Pilot qui suivront, prennent donc le style du portfolio : fond porcelaine, « touches » avec leur tranche et leur ombre, Space Grotesk, ardoise pour l'action.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs :**

- tous les écrans de Ra Budget redessinés selon la charte : application connectée, connexion, pages de lien `/t/…` et `/invite/…` ;
- le paquet de design partagé `@ra/ui` porte la charte, pour que le portail (lot 8) et les coquilles Devis, Sign et CRM (lot 9) naissent directement dans ce style ;
- les e-mails reprennent les couleurs de la charte.

**Non-objectifs :**

- la scène 3D d'ouverture du portfolio (Three.js) : elle reste propre au portfolio ;
- de nouvelles fonctionnalités : seule l'apparence change, pas le fonctionnement.

**Anti-objectifs (un échec même si « ça marche ») :**

- un écran qui ne ressemble plus aux autres ;
- un texte moins lisible qu'avant : contraste, taille ;
- une fonctionnalité cassée ou un test qui passe au rouge ;
- une police ou un service payant.

## 3. Décisions de Raouf

1. **Un thème clair seulement.** Le mode sombre est supprimé, comme sur le portfolio.
2. **Une couleur par app, prise dans la charte :**

| App                | Couleur   | Face      | Tranche   | Encre (texte)         |
| ------------------ | --------- | --------- | --------- | --------------------- |
| Ra Pilot (portail) | Ardoise   | `#2A2F3D` | `#141822` | `#FFFFFF` sur la face |
| Ra Budget          | Menthe    | `#BDEBDC` | `#86D3BA` | `#0B6B52`             |
| Ra Devis           | Miel      | `#FFE3A3` | `#F2C766` | `#7A5200`             |
| Ra Sign            | Pervenche | `#B4C3FF` | `#8EA2F0` | `#2F47C4`             |
| Ra CRM             | Argile    | `#FFB59C` | `#EE9478` | `#A63A12`             |

3. **Le bouton principal est ardoise dans toutes les apps** (`slate` + `block-primary`). La couleur de l'app apparaît sur :
   - son logo ;
   - ses cartes mises en avant ;
   - ses surtitres (en encre) ;
   - l'onglet actif ;
   - ses jauges et ses graphiques.
4. **Les pastilles de couleur des catégories restent multicolores** : pastilles-cubes de 22 px, rayon 6 px, prises parmi menthe, miel, pervenche, argile et ardoise. C'est voulu, même si ces couleurs sont aussi celles d'autres apps.
   - Il y a 18 catégories pour 5 couleurs. _Mon choix :_ une couleur par famille de catégories, avec des répétitions :
     - menthe pour le quotidien (alimentation, boissons, hygiène, entretien, santé) ;
     - miel pour la maison (logement, énergie, abonnements) ;
     - pervenche pour les déplacements et la technologie (transport, high-tech, éducation) ;
     - argile pour les loisirs (restauration, loisirs, habillement, cadeaux) ;
     - ardoise pour la famille et le reste (enfants, animaux, autre).
   - Le nom de la catégorie est toujours affiché à côté, pour que la couleur ne soit jamais le seul repère.
5. **La maquette validée** montre le tableau de bord et le bilan d'une Team :
   - grand chiffre en 300 (-0,045 em), seconde ligne en `ink-3` ;
   - surtitre « 01 · Novembre » en encre de l'app ;
   - cartes blanches `block` ;
   - jauge menthe ;
   - carte « On te doit » en menthe ;
   - pastille « En ligne » `ok-*`.

## 4. La charte appliquée (valeurs exactes)

**Couleurs neutres :**

- `paper` `#EEF0F4` (fond), `face` `#FFFFFF`, `edge` `#D9DDE6` ;
- `ink` `#161922`, `ink-2` `#4B5263`, `ink-3` `#6E7586` ;
- `line` `rgba(22,25,34,0.10)`, `line-2` `rgba(22,25,34,0.18)`.

**Statut :** `ok-bg` `#DDF5E6`, `ok-ink` `#155C33`, `ok-edge` `#B5E3C6`, `ok-dot` `#22A355`.

**Braise :** `ember` `#FF7A50`, jamais en texte.

**Règles de contraste :**

- `ink-3` (4,0:1 sur `paper`) seulement pour les métadonnées en 500, d'au moins 13 px, et pour les grands titres ;
- `peri-ink` sur `peri` (4,3:1) en 500 et d'au moins 15 px.

**Typographie :** Space Grotesk 300, 400, 500 et 600, licence OFL.

- Titres : graisse 300, approche négative (-0,045 à -0,025 em), interligne de 0,96 à 1,08.
- Texte courant en 400 ; libellés, surtitres et métadonnées en 500.
- Chiffres tabulaires pour les montants, les dates et les compteurs.
- Majuscule en début de phrase seulement ; point médian pour séparer les métadonnées.
- Les tailles du portfolio sont pensées pour un grand écran. Dans l'app, on reprend la même hiérarchie avec des tailles adaptées au téléphone : grand chiffre autour de 38 px, titre d'écran autour de 28 px, texte courant 16 px, métadonnées 13 px.

**Formes :**

- rayons : 20 px (cartes), 14 px (boutons et lignes), 9 px (logo de 32 px), 6 px (pastilles-cubes), pilule pour les statuts ;
- bouton : 50 px de haut, marge interne de 24 px, libellé 15 px en 500 ;
- focus : anneau de 2 px `peri-ink`, décalé de 3 px.

**Ombres (« la touche ») :**

- `block` : `0 1px 0 rgba(255,255,255,0.9) inset, 0 6px 0 -1px #D9DDE6, 0 22px 40px -22px rgba(22,25,34,0.35)`, pour les cartes ;
- `block-low` : `0 1px 0 rgba(255,255,255,0.9) inset, 0 3px 0 -1px #D9DDE6, 0 10px 18px -12px rgba(22,25,34,0.3)`, pour le bouton clair et les lignes ;
- `block-primary` : `0 1px 0 rgba(255,255,255,0.15) inset, 0 5px 0 0 #141822, 0 18px 30px -16px rgba(22,25,34,0.6)`, pour le bouton ardoise ;
- `block-pressed` : `0 1px 0 0 #D9DDE6, 0 0 0 1px rgba(22,25,34,0.10)`. Au clic, la touche descend de 4 px en 140 ms, courbe `cubic-bezier(0.23, 1, 0.32, 1)`.
- Une carte de la couleur de l'app prend sa tranche colorée, par exemple `0 6px 0 -1px #86D3BA` pour la menthe.

**Mouvement :**

- survol en 180 ms ;
- tout respecte `prefers-reduced-motion` : plus de translation, et l'état final s'affiche directement.

**Icônes :** trait de 1,75 px, extrémités arrondies, 16 px dans les boutons. Les icônes Lucide déjà utilisées conviennent, avec `strokeWidth={1.75}`.

**Fond de page :** `paper` uni dans l'app. Les halos pervenche et argile et la grille isométrique du portfolio sont réservés au portail Ra Pilot (lot 8).

## 5. Approche choisie

Trois approches ont été envisagées :

- **A, retenue : par le design partagé, puis des retouches écran par écran.**
  1. `@ra/ui` reçoit la charte : jetons de couleur, police, ombres, rayons, et des composants touche (bouton, carte, pastille, ligne, champ, avis, surtitre, grand chiffre).
  2. Ra Budget suit en grande partie d'elle-même.
  3. Chaque écran est ensuite repris et vérifié dans le navigateur.
- **B : tout redessiner écran par écran.** Abandonnée : c'est plus long, et les écrans risquent de dériver les uns des autres, ce qui va contre « même marque ».
- **C : un simple changement de couleurs.** Écartée : elle ne donne ni la touche, ni la typographie, donc pas « le même auteur ».

**Place dans le plan :** ce chantier devient le **lot 7 bis**, juste avant le portail (lot 8).

## 6. Ce qui change dans le code

- **`packages/shared/ui` :**
  - `palette.ts` : une seule palette claire, avec les jetons de la charte. `createTheme` ne produit plus de version sombre. L'accent d'une app devient face, tranche et encre ; le bouton principal est toujours ardoise.
  - `theme.tsx` : `useTheme` ne lit plus le mode du téléphone.
  - Composants :
    - le bouton, avec les variantes ardoise, claire, discrète et danger, la touche et l'enfoncement ;
    - le champ ;
    - l'avis ;
    - de nouveaux composants : carte, pastille de statut, pastille-cube, surtitre, grand chiffre.
  - La police est chargée une fois, à un seul endroit.
  - Les tests de la palette sont mis à jour : une seule palette, et les contrastes vérifiés pour chaque encre sur sa face.
- **`packages/shared/apps` :** le catalogue donne les couleurs du tableau de la section 3, en clair seulement.
- **`apps/budget` :**
  - `app.json` : `userInterfaceStyle: "light"`, fond de démarrage `paper` ;
  - navigation et onglets aux couleurs de la charte ;
  - chaque écran de `src/app` et `src/features` repris : titres en 300, montants en chiffres tabulaires, cartes `block`, aucune couleur écrite en dur hors des jetons ;
  - les 120 graisses 600 à 900 sont ramenées à l'échelle de la charte (300 à 600) ;
  - le crochet `use-color-scheme` devient inutile.
- **`supabase/functions/_shared/email-templates.ts` :** couleurs de la charte, bouton ardoise. Police de secours système, car la plupart des messageries n'affichent pas les polices web. Le texte des e-mails ne change pas.

## 7. Laissé à la personne qui développe

- La façon de rendre la tranche et l'ombre sur iPhone et Android : propriété `boxShadow` de React Native ou couche dessous. Le rendu web doit correspondre à la maquette, et le mobile s'en approcher au plus près.
- Le paquet de la police, gratuit et OFL : par exemple `@expo-google-fonts/space-grotesk` ou des fichiers locaux.
- Le découpage exact des nouveaux composants et le nombre d'écrans par étape.
- Les tailles fines dans la hiérarchie de la section 4.

## 8. Vérification

- Les tests existants restent verts : Vitest, types, lint, et les 11 séries SQL qui ne sont pas touchées.
- Les nouveaux tests de palette couvrent les contrastes AA des paires texte et fond utilisées.
- Chaque écran est vérifié dans le navigateur, en largeur téléphone (375 px) et ordinateur, avec captures. Aucune erreur dans la console.
- La mise en production (site et fonction e-mail) n'a lieu qu'avec l'accord explicite de Raouf.

## 9. Retour en arrière

Tout est fait sur la branche `restructure/ra-pilot`, en commits séparés : le design partagé d'abord, puis les écrans par groupes. Revenir en arrière, c'est annuler ces commits et republier, car rien ne touche à la base de données.
