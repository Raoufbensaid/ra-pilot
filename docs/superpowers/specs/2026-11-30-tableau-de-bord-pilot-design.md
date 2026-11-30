# Tableau de bord Ra Pilot : conception

- **Date** : 30/11/2026.
- **Demande** : retour de Raouf après la restructuration : « une sorte de dashboard pour toutes les informations de toutes les SaaS », façon « data analyst ».
- **Statut** : forme A et maquette validées par Raouf le 30/11/2026. Détail des actions accepté et feu vert pour tout développer le 30/11/2026 ; la mise en production attend son accord.

## 1. Intention

En ouvrant Ra Pilot, Raouf veut voir **en un coup d'œil** ce qui demande son action dans toutes ses apps, puis **l'état de ses chiffres** présenté comme le ferait un analyste : indicateurs, comparaisons, tendance, répartition, remarque utile. Le portail devient un vrai tableau de bord, pas seulement une liste d'apps.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs :**

- un écran d'accueil du portail organisé en sections (voir 4), web et mobile ;
- une forme qui accueille les futures apps (Devis, Sign, CRM) sans redessiner l'écran : chaque app apporte ses actions et sa section de chiffres ;
- aujourd'hui, seule Ra Budget remplit le tableau de bord.

**Non-objectifs :**

- les chiffres de Devis, Sign et CRM (elles n'ont pas encore de données) ;
- un fil d'activité (forme C, écartée pour l'instant) ;
- des filtres de période ou des graphiques interactifs : l'écran montre le mois en cours.

**Anti-objectifs (un échec même si « ça marche ») :**

- un chiffre du tableau de bord **différent** de celui du Bilan de Ra Budget pour la même période ;
- le portail qui lit directement les tables de Ra Budget (la règle d'isolation) ;
- une IA ou un service payant pour les calculs ou la remarque « À retenir » ;
- un écran plus lent ou cassé quand une app n'a pas de données (compte neuf, mois vide).

## 3. Approches

- **A, retenue par Raouf : « Ce qui t'attend » d'abord**, puis les chiffres clés par app, puis les raccourcis. Ce qui demande une action est visible tout de suite, et chaque app s'ajoute en apportant ses lignes et sa section.
- **B : une grande carte par app** avec ses chiffres et un graphique. Écartée : les actions restent dispersées et l'écran s'allonge à chaque app.
- **C : un fil d'activité.** Écarté : on n'y voit ni ce qui reste à faire, ni l'état des chiffres. Possible complément plus tard.

## 4. L'écran validé (maquette du 30/11/2026)

De haut en bas, dans la charte du portfolio (porcelaine, cartes blanches « touche », Space Grotesk, ardoise pour l'action, menthe pour Ra Budget) :

1. **En-tête** : logo Ra Pilot, accès aux Paramètres, surtitre « date · Vue d'ensemble », « Bonjour <pseudo> / voici tes chiffres ».
2. **À traiter (n)** : une liste unique de toutes les actions qui attendent Raouf, toutes apps confondues. Chaque ligne : pastille de la couleur de l'app, phrase courte, nom de l'app, et un appui ouvre la bonne page de l'app. Si rien n'attend : une ligne « Rien à traiter ».
3. **Chiffres clés de Ra Budget** (4 tuiles) :
   - **Dépensé ce mois**, avec l'écart en % par rapport au mois précédent ;
   - **Budget restant**, avec une jauge et « x % de <budget> » (si aucun budget n'est défini : une invitation à le définir dans Ra Budget) ;
   - **Projection fin de mois** et sa conclusion (« Sous ton budget » ou « Au-dessus de ton budget ») ;
   - **Teams** (tuile menthe) : ce qu'on te doit, et ce que tu dois.
4. **Tendance sur 6 mois** : barres mensuelles, le mois en cours en menthe, les autres en gris, ligne pointillée de la moyenne.
5. **Où part ton argent** : les 4 plus grosses catégories du mois, avec leur pastille de couleur habituelle et le montant.
6. **À retenir** : une remarque calculée, au plus une (voir 5.3). Rien n'est affiché s'il n'y a rien de notable.
7. **Tes apps** : les raccourcis (Budget, puis Devis, Sign, CRM « bientôt », et les apps à activer).

Les montants sont en chiffres tabulaires. Un compte neuf ou un mois vide affiche des zéros et des sections vides lisibles, jamais une erreur.

## 5. Données et calculs

### 5.1 Passerelle

- Ra Budget reste isolée : le portail lit **uniquement** une passerelle nommée, la nouvelle fonction `budget.pilot_dashboard()`, créée par une **nouvelle migration**. Elle est `security definer`, réservée aux comptes connectés, et ne renvoie que les données du compte connecté. `budget.pilot_summary()` reste en place, inchangée.
- **Décision de Raouf (30/11/2026)** : la passerelle peut transmettre le **détail des actions à traiter** (titre, nom de la Team, montant, nom de la personne), puisque ce sont ses propres données, montrées à lui seul.
- **Égalité avec le Bilan par construction** (_mon choix_) : plutôt que de recopier en SQL les règles du Bilan (répartition des remises au plus fort reste, part de Team…), la passerelle transmet le strict nécessaire de tes dépenses des 9 derniers mois (date, total payé, et pour chaque article seulement son prix et sa catégorie, sans libellé ni magasin) et tes parts de Team validées. Le portail calcule ensuite avec **les mêmes fonctions** que le Bilan (`@ra/insights`). Les chiffres ne peuvent donc pas diverger.
- Elle renvoie aussi : le budget mensuel, ce qu'on te doit et ce que tu dois dans les Teams, et les actions à traiter (5.2).
- `security.sql` ajoute `pilot_dashboard` à la liste des fonctions ouvertes aux comptes connectés.

### 5.2 Actions à traiter (Ra Budget)

Ce qui attend **une réponse de Raouf** dans Ra Budget, d'après l'état réel des données (pas seulement les notifications non lues) :

- une dépense de Team à valider (il est payeur ou bénéficiaire et n'a pas validé la version en cours) ;
- un bilan de Team à valider ;
- un remboursement déclaré qu'il doit confirmer (il est le créancier) ;
- un remboursement qu'il doit faire et qu'il n'a pas encore déclaré ;
- une invitation à une Team.

Chaque action porte : son type, le nom de la Team, un libellé court (par exemple le titre de la dépense et le montant), et l'identifiant nécessaire pour ouvrir la bonne page de Ra Budget. La liste est triée de la plus ancienne à la plus récente et limitée aux 10 premières, avec le nombre total.

### 5.3 Calculs

- **Écart avec le mois précédent** : comme le Bilan (mêmes règles de comparaison).
- **Projection fin de mois** : dépensé à ce jour ÷ jours écoulés × jours du mois. _Mon choix_ : un calcul simple et explicable.
- **À retenir** : la catégorie du mois dont l'écart avec sa moyenne des 3 mois précédents est le plus fort, si cet écart dépasse 25 % **et** 20 €. Sinon, aucune remarque. _Mon choix_ : seuils pour éviter les remarques sur de petits montants.
- **Tendance** : moyenne des 6 mois affichés.
- **Teams, on te doit et tu dois** (_mon choix_) : les remboursements calculés à la clôture qui restent à recevoir ou à faire (montant moins ce qui est confirmé). Les soldes provisoires des Teams encore actives n'y figurent pas, car ils changent à chaque dépense.

## 6. Mobile et web

Le même écran sur le web (`/`) et dans l'app mobile Ra Pilot. Une action ouvre la page de Ra Budget sur le web (`/budget/…`) et l'adresse `rabudget://…` sur mobile, comme les raccourcis actuels.

## 7. Laissé à la personne qui développe

- Le détail du JSON de la passerelle et le découpage des composants du portail.
- La façon de garantir l'égalité avec le Bilan (calcul en SQL testé contre `@ra/insights`, ou autre).
- Les textes exacts (français et anglais, mêmes clés), dans le ton tutoyé.
- Le dessin des graphiques (SVG ou composants), tant qu'il suit la maquette et reste lisible au lecteur d'écran.

## 8. Vérification

- Tests SQL de la passerelle, en transaction annulée : chiffres d'un compte d'essai (personnel et Teams), actions attendues pour chaque type, compte neuf sans données, et refus pour un visiteur sans compte.
- Tests Vitest du calcul du tableau de bord dans `@ra/insights`, qui réutilise les fonctions du Bilan.
- Tests Vitest de la projection, de la remarque « À retenir » et des cas vides.
- Vérification dans le navigateur, en largeur téléphone et ordinateur, avec le compte de Raouf pour les vraies données.
- Mise en production (migration, publication) seulement avec l'accord de Raouf.

## 9. Retour en arrière

Travail sur la branche `feat/tableau-de-bord`. La migration ajoute ou remplace la passerelle sans toucher aux données : une migration inverse remet l'ancienne version. Le portail revient au commit précédent.
