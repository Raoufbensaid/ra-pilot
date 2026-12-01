/**
 * Logique pure de Ra CRM : étapes des affaires, pipeline, tâches, validation.
 * La base (crm.*) applique les mêmes règles. Montants en centimes entiers ;
 * dates au format « AAAA-MM-JJ ».
 */

export const STAGES = ["new", "proposal", "negotiation", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];
export const OPEN_STAGES = ["new", "proposal", "negotiation"] as const;

export const CONTACT_STATUSES = ["prospect", "client", "inactive"] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const ACTIVITY_KINDS = ["call", "email", "meeting", "note"] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export interface Deal {
  stage: Stage;
  amountCents: number;
  closedOn: string | null;
}

/** Une affaire encore en cours (ni gagnée ni perdue). */
export function isOpen(stage: Stage): boolean {
  return (OPEN_STAGES as readonly string[]).includes(stage);
}

export interface StageTotal {
  count: number;
  cents: number;
}

export interface Pipeline {
  byStage: Record<Stage, StageTotal>;
  openCount: number;
  openCents: number;
}

/** Nombre et montant des affaires par étape, et total des affaires ouvertes. */
export function pipeline(deals: Deal[]): Pipeline {
  const byStage = Object.fromEntries(STAGES.map((s) => [s, { count: 0, cents: 0 }])) as Record<
    Stage,
    StageTotal
  >;
  for (const d of deals) {
    byStage[d.stage].count += 1;
    byStage[d.stage].cents += d.amountCents;
  }
  const open = OPEN_STAGES.map((s) => byStage[s]);
  return {
    byStage,
    openCount: open.reduce((n, s) => n + s.count, 0),
    openCents: open.reduce((n, s) => n + s.cents, 0),
  };
}

/** Affaires gagnées depuis le 1er du mois de `today`. */
export function wonThisMonth(deals: Deal[], today: string): StageTotal {
  const monthStart = `${today.slice(0, 7)}-01`;
  const won = deals.filter(
    (d) => d.stage === "won" && d.closedOn !== null && d.closedOn >= monthStart,
  );
  return { count: won.length, cents: won.reduce((n, d) => n + d.amountCents, 0) };
}

export type TaskBucket = "overdue" | "today" | "upcoming" | "done";

/** Place d'une tâche dans l'écran « Aujourd'hui ». */
export function taskBucket(task: { dueOn: string; done: boolean }, today: string): TaskBucket {
  if (task.done) return "done";
  if (task.dueOn < today) return "overdue";
  return task.dueOn === today ? "today" : "upcoming";
}

/** Vraie date du calendrier au format « AAAA-MM-JJ ». */
export function isIsoDate(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

export type ContactError = "name_missing" | "status_invalid";
export function validateContact(c: { name: string; status: string }): ContactError[] {
  const errors: ContactError[] = [];
  if (c.name.trim() === "") errors.push("name_missing");
  if (!(CONTACT_STATUSES as readonly string[]).includes(c.status)) errors.push("status_invalid");
  return errors;
}

export type DealError = "title_missing" | "amount_invalid" | "stage_invalid";
export function validateDeal(d: {
  title: string;
  amountCents: number;
  stage: string;
}): DealError[] {
  const errors: DealError[] = [];
  if (d.title.trim() === "") errors.push("title_missing");
  if (!Number.isInteger(d.amountCents) || d.amountCents < 0) errors.push("amount_invalid");
  if (!(STAGES as readonly string[]).includes(d.stage)) errors.push("stage_invalid");
  return errors;
}

export type TaskError = "title_missing" | "date_invalid";
export function validateTask(t: { title: string; dueOn: string }): TaskError[] {
  const errors: TaskError[] = [];
  if (t.title.trim() === "") errors.push("title_missing");
  if (!isIsoDate(t.dueOn)) errors.push("date_invalid");
  return errors;
}
