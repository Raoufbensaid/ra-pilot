import { describe, expect, it } from "vitest";
import { createsCycle, ganttBars, isLate, monthGrid, progress, STATUSES } from "../src";

const T = (id: string, status: string, extra: Record<string, unknown> = {}) =>
  ({
    id,
    status,
    parent_id: null,
    start_date: null,
    due_date: null,
    ...extra,
  }) as never;

describe("avancement", () => {
  it("compte les tâches terminées (sous-tâches comprises)", () => {
    expect(progress([T("a", "done"), T("b", "todo"), T("c", "done"), T("d", "in_progress")])).toBe(
      50,
    );
    expect(progress([])).toBe(0);
  });

  it("signale une tâche en retard seulement si elle n'est pas finie", () => {
    expect(isLate({ status: "todo", due_date: "2026-11-30" }, "2026-12-01")).toBe(true);
    expect(isLate({ status: "done", due_date: "2026-11-30" }, "2026-12-01")).toBe(false);
    expect(isLate({ status: "todo", due_date: null }, "2026-12-01")).toBe(false);
  });

  it("garde l'ordre des colonnes du Kanban", () => {
    expect(STATUSES).toEqual(["todo", "in_progress", "review", "done"]);
  });
});

describe("dépendances", () => {
  it("refuse une dépendance qui ferait une boucle", () => {
    const deps = [
      { task_id: "b", depends_on: "a" },
      { task_id: "c", depends_on: "b" },
    ];
    expect(createsCycle(deps, "a", "c")).toBe(true);
    expect(createsCycle(deps, "a", "a")).toBe(true);
    expect(createsCycle(deps, "c", "a")).toBe(false);
  });
});

describe("Gantt et calendrier", () => {
  it("place les barres en pourcentage de la période", () => {
    const bars = ganttBars(
      [
        T("a", "todo", { start_date: "2026-12-01", due_date: "2026-12-10" }),
        T("b", "todo", { due_date: "2026-12-20" }),
      ],
      "2026-12-01",
      "2026-12-31",
    );
    expect(bars[0]).toMatchObject({ id: "a", left: 0, width: 32.3 });
    expect(bars[1]).toMatchObject({ id: "b", left: 61.3, width: 3.2 });
  });

  it("construit la grille du mois du lundi au dimanche", () => {
    const grid = monthGrid("2026-12-15");
    expect(grid[0]?.[0]).toBe("2026-11-30");
    expect(grid.every((w) => w.length === 7)).toBe(true);
    expect(grid.flat()).toContain("2026-12-31");
  });
});
