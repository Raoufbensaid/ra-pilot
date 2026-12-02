/**
 * Règles de Ra Project partagées par l'écran (la base reste la référence) :
 * avancement, retard, cycles de dépendances, barres du Gantt, grille du mois.
 */

export const STATUSES = ["todo", "in_progress", "review", "done"] as const;
export type TaskStatus = (typeof STATUSES)[number];
export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PROJECT_STATUSES = ["planning", "active", "on_hold", "done", "cancelled"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export interface TaskLike {
  id: string;
  status: string;
  parent_id: string | null;
  start_date: string | null;
  due_date: string | null;
}

export function progress(tasks: { status: string }[]): number {
  if (tasks.length === 0) return 0;
  return Math.round((tasks.filter((t) => t.status === "done").length / tasks.length) * 100);
}

export function isLate(t: { status: string; due_date: string | null }, today: string): boolean {
  return t.status !== "done" && t.due_date !== null && t.due_date < today;
}

/** Vrai si « task dépend de dependsOn » créerait une boucle. */
export function createsCycle(
  deps: { task_id: string; depends_on: string }[],
  task: string,
  dependsOn: string,
): boolean {
  if (task === dependsOn) return true;
  // Boucle si `task` est déjà (indirectement) un prérequis de `dependsOn`.
  const seen = new Set<string>();
  const stack = [dependsOn];
  while (stack.length) {
    const cur = stack.pop() as string;
    if (cur === task) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const d of deps) if (d.task_id === cur) stack.push(d.depends_on);
  }
  return false;
}

function dayIndex(iso: string): number {
  return Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000);
}

/** Barres du Gantt : position et largeur en % de la période (1 jour minimum). */
export function ganttBars<T extends TaskLike>(
  tasks: T[],
  from: string,
  to: string,
): (T & { left: number; width: number })[] {
  const span = dayIndex(to) - dayIndex(from) + 1;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return tasks
    .filter((t) => t.due_date || t.start_date)
    .map((t) => {
      const start = Math.max(dayIndex(t.start_date ?? (t.due_date as string)), dayIndex(from));
      const end = Math.min(dayIndex(t.due_date ?? (t.start_date as string)), dayIndex(to));
      return {
        ...t,
        left: r1(((start - dayIndex(from)) / span) * 100),
        width: r1((Math.max(1, end - start + 1) / span) * 100),
      };
    })
    .filter((b) => b.left < 100 && b.left + b.width > 0);
}

/** Semaines (lundi → dimanche) couvrant le mois de la date. */
export function monthGrid(anchor: string): string[][] {
  const first = new Date(`${anchor.slice(0, 7)}-01T00:00:00Z`);
  const start = new Date(first);
  start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
  const weeks: string[][] = [];
  const cur = new Date(start);
  do {
    const week: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      week.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    weeks.push(week);
  } while (cur.getUTCMonth() === first.getUTCMonth());
  return weeks;
}
