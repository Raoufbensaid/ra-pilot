/**
 * Règles de Ra RH partagées par l'écran (la base reste la référence) : jours
 * fériés français, jours ouvrés d'un congé, période d'essai.
 * Ra RH n'est pas un logiciel de paie : aucun calcul de salaire ici.
 */

export const LEAVE_KINDS = ["paid", "rtt", "sick", "unpaid", "family", "other"] as const;
export type LeaveKind = (typeof LEAVE_KINDS)[number];
export const CONTRACT_KINDS = [
  "cdi",
  "cdd",
  "interim",
  "apprentice",
  "intern",
  "freelance",
] as const;
export type ContractKind = (typeof CONTRACT_KINDS)[number];
export const EMPLOYEE_STATUSES = ["onboarding", "active", "leaving", "left"] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];
export const REVIEW_KINDS = ["annual", "professional", "probation", "other"] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];

function iso(y: number, m: number, d: number): string {
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
}

function add(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Dimanche de Pâques (algorithme de Meeus). */
export function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(year, month, day);
}

/** Les 11 jours fériés de métropole. */
export function frenchHolidays(year: number): string[] {
  const e = easter(year);
  return [
    iso(year, 1, 1),
    add(e, 1),
    iso(year, 5, 1),
    iso(year, 5, 8),
    add(e, 39),
    add(e, 50),
    iso(year, 7, 14),
    iso(year, 8, 15),
    iso(year, 11, 1),
    iso(year, 11, 11),
    iso(year, 12, 25),
  ].sort();
}

export function isHoliday(day: string): boolean {
  return frenchHolidays(Number(day.slice(0, 4))).includes(day);
}

/** Jours ouvrés (lundi → vendredi, hors fériés) entre deux dates incluses. */
export function workingDays(
  start: string,
  end: string,
  half: { halfStart?: boolean; halfEnd?: boolean } = {},
): number {
  if (end < start) return 0;
  let total = 0;
  for (let day = start; day <= end; day = add(day, 1)) {
    const wd = new Date(`${day}T00:00:00Z`).getUTCDay();
    if (wd === 0 || wd === 6 || isHoliday(day)) continue;
    let value = 1;
    if (day === start && half.halfStart) value -= 0.5;
    if (day === end && half.halfEnd && day !== start) value -= 0.5;
    total += value;
  }
  return total;
}

/** État de la période d'essai à une date : en cours, fin dans 30 jours, terminée. */
export function probationStatus(
  probationEnd: string | null,
  today: string,
): "none" | "running" | "ending" | "over" {
  if (!probationEnd) return "none";
  if (probationEnd < today) return "over";
  return probationEnd <= add(today, 30) ? "ending" : "running";
}
