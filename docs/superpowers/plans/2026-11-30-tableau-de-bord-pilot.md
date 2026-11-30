# Tableau de bord Ra Pilot : plan d'exécution

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** remplacer l'accueil du portail par le tableau de bord validé (À traiter, chiffres clés, tendance, catégories, À retenir, raccourcis).

**Architecture :** une passerelle SQL `budget.pilot_dashboard()` transmet les données brutes minimales ; une fonction pure `dashboardDigest` dans `@ra/insights` calcule les chiffres avec les mêmes fonctions que le Bilan ; le portail affiche.

**Tech Stack :** Supabase (plpgsql), Vitest, Expo Router, React Native Web, react-native-svg, `@ra/ui`.

**Spec :** `docs/superpowers/specs/2026-11-30-tableau-de-bord-pilot-design.md`.

## Global Constraints

- Branche `feat/tableau-de-bord`. Production (migration envoyée, fusion, publication) : accord de Raouf avant chaque action.
- Montants en centimes entiers ; textes `fr.ts` et `en.ts` avec les mêmes clés, ton tutoyé.
- Charte du portfolio : `Text` de `@ra/ui`, couleurs par jetons, Space Grotesk, menthe pour Ra Budget.
- Ne jamais modifier une migration envoyée ; tests SQL en transaction annulée.

## Review Focus

1. Compte neuf (aucune dépense, aucune Team, aucun budget) : écran lisible, zéros, aucune erreur.
2. Mois précédent à zéro : pas d'écart en % (pas de division par zéro).
3. Une action qui concerne une Team dont la personne a été retirée ne doit pas apparaître.
4. Visiteur sans compte : la passerelle refuse (`42501`).
5. Plus de 10 actions : 10 lignes affichées, le compteur donne le vrai total.

---

### Task 1: Passerelle `budget.pilot_dashboard()`

**Files :** créer `supabase/migrations/20261130100000_pilot_dashboard.sql` et `supabase/tests/pilot/dashboard.sql` ; modifier `supabase/tests/security.sql`.

**Produces :** `budget.pilot_dashboard() returns jsonb` :

```
{ today, monthly_budget_cents|null, owed_cents, owe_cents, action_count,
  actions: [{ kind, team_id, team_name, expense_id|null, title|null, amount_cents|null, person|null, at }],
  purchases: [{ id, on, total_paid_cents|null, items: [{ cents|null, category|null }] }],
  team_shares: [{ id, on, cents, category|null }] }
```

`kind` ∈ `expense_to_approve`, `settlement_to_approve`, `repayment_to_confirm`, `repayment_to_send`, `team_invitation`. Actions triées de la plus ancienne à la plus récente, 10 au plus. Dépenses et parts depuis le 1er jour du mois courant moins 8 mois.

- [ ] Écrire `dashboard.sql` : compte vide (zéros, tableaux vides), dépense personnelle avec articles, dépense de Team en attente (action pour le bénéficiaire, pas pour le tiers hors Team), membre retiré sans action, refus `42501` pour `anon`.
- [ ] Répéter la migration avec `rehearse-migration.mjs` et les tests : échec attendu avant la fonction, succès après.
- [ ] Ajouter `pilot_dashboard` dans `security.sql` et rejouer tous les tests SQL en répétition.
- [ ] Commit.

### Task 2: `dashboardDigest` dans `@ra/insights`

**Files :** créer `packages/budget/insights/src/dashboard.ts` et `test/dashboard.test.ts` ; exporter depuis `src/index.ts`.

**Consumes :** `summarizeMonth`, `compareToPrevious`, `categoryTotals`, `budgetStatus`, `shiftMonth`, `monthOf`.

**Produces :** `dashboardDigest(purchases: InsightPurchase[], today: string, monthlyBudgetCents: number | null): DashboardDigest` avec `monthCents`, `comparison`, `projectionCents`, `budget` (restant, part), `trend` (6 mois `{ month, cents }` du plus ancien au courant, `averageCents`), `topCategories` (4), `insight` (`{ category, cents, averageCents, ratio } | null`).

- [ ] Tests : mêmes chiffres que `summarizeMonth` et `compareToPrevious` ; tendance de 6 mois avec mois vides à 0 ; remarque seulement au-delà de 25 % **et** 2 000 centimes sur la moyenne des 3 mois précédents ; aucune remarque sans historique ; budget absent → `budget: null`.
- [ ] Les voir échouer, implémenter, les voir passer. Commit.

### Task 3: Écran du portail

**Files :** créer `apps/pilot/src/features/dashboard/{api.ts,todo-card.tsx,kpis.tsx,trend-chart.tsx,categories.tsx,insight.tsx,links.ts}` ; modifier `apps/pilot/src/app/(app)/index.tsx`, `apps/pilot/src/i18n/{fr,en}.ts`, `apps/pilot/package.json` (`@ra/insights`, `@ra/core`), `apps/pilot/src/features/apps/api.ts` (adresse par défaut `https://ra-pilot.pages.dev`).

- [ ] `useDashboard()` : appelle la passerelle, convertit en `InsightPurchase` (parts de Team comme dans Ra Budget), renvoie `{ digest, actions, actionCount, owedCents, oweCents }`.
- [ ] `budgetLink(action)` : `/budget/teams/<id>/expenses/<expenseId>` pour une dépense, `/budget/teams/<id>` sinon, `/budget/teams` pour une invitation ; adresse `rabudget://` équivalente sur mobile.
- [ ] Composer l'accueil dans l'ordre de la maquette ; les sections Budget n'apparaissent que si Ra Budget est activée.
- [ ] Types, Biome, vérification dans le navigateur (375 px et ordinateur, sans erreur console). Commit.

### Task 4: Vérification finale

- [ ] `biome check`, `typecheck`, `test`, `test:emails`, `test:tooling`, `build:site`.
- [ ] Demander l'accord de Raouf pour : envoyer la migration, fusionner dans `main` (publication automatique).
