# Disposition du tableau de bord de Ra Pilot : plan

**Conception :** `docs/superpowers/specs/2026-12-01-pilot-dashboard-layout-design.md`

## Tâche 1 : actions rapides dans `@ra/apps`

- `RaApp.quickAction: { path: string; label: { fr: string; en: string } } | null`.
- budget `/` « Ajouter une dépense », devis `/quote/edit` « Nouveau devis »,
  sign `/request/new` « Faire signer », crm `/contact/edit` « Nouveau contact »,
  pilot `null`.
- `quickActions(active: RaApp[]): RaApp[]` garde l'ordre et ignore les apps sans action.
- Tests d'abord (`packages/shared/apps/test/quick-actions.test.ts`) : chaque
  chemin commence par « / », chaque route visée existe dans `apps/<id>/src/app`.

## Tâche 2 : coquille du portail (`apps/pilot`)

- `features/shell/nav.tsx` : `Sidebar` (large) et `MenuBar` + tiroir (étroit).
- `(app)/_layout.tsx` : menu à gauche à partir de 900 px, sinon barre du haut ;
  contenu dans un `Slot`.

## Tâche 3 : accueil

- `features/dashboard/home.tsx` : `QuickActions`, `BudgetHero`, `AppTiles`.
- `(app)/index.tsx` : bonjour, actions rapides, [grand bloc | À traiter], tuiles,
  apps à activer / à venir.

## Tâche 4 : page d'une app

- `(app)/apps/[id].tsx` : en-tête, « Ouvrir », action rapide, À traiter de
  l'app, détail actuel (Kpis, courbe, catégories, conseil, ou Kpis de l'app).
- App inconnue → accueil ; app non ouverte → carte « Activer ».

## Vérification

biome (CI en LF), typecheck, test, test:tooling ; navigateur en large et en
étroit ; publication sur le site d'essai `apercu`.
