/**
 * Règles de Ra Time partagées par l'écran (les mêmes que la base, qui reste la
 * référence) : actions de pointage possibles, temps travaillé en direct,
 * heures supplémentaires à deux paliers.
 */

export type PunchKind = "in" | "out" | "break_start" | "break_end";
export type ClockState = "off" | "working" | "break";

export interface Punch {
  kind: PunchKind;
  at: string;
}

export const PUNCH_KINDS: PunchKind[] = ["in", "break_start", "break_end", "out"];
export const ABSENCE_KINDS = [
  "leave",
  "sick",
  "unpaid",
  "training",
  "unjustified",
  "other",
] as const;
export type AbsenceKind = (typeof ABSENCE_KINDS)[number];

export function stateAfter(last: PunchKind | undefined): ClockState {
  if (last === "in" || last === "break_end") return "working";
  if (last === "break_start") return "break";
  return "off";
}

export function allowedActions(state: ClockState): PunchKind[] {
  if (state === "working") return ["break_start", "out"];
  if (state === "break") return ["break_end"];
  return ["in"];
}

/** Minutes travaillées du jour, période en cours comprise. */
export function liveWorked(punches: Punch[], now: Date): number {
  let total = 0;
  for (let i = 0; i < punches.length; i += 1) {
    const p = punches[i];
    if (!p || (p.kind !== "in" && p.kind !== "break_end")) continue;
    const end = punches[i + 1]?.at ? new Date(punches[i + 1]?.at as string) : now;
    total += Math.max(0, (end.getTime() - new Date(p.at).getTime()) / 60000);
  }
  return Math.round(total);
}

export interface OvertimeRules {
  weekly_target_min: number;
  ot_tier1_limit_min: number;
}

export function overtimeSplit(worked: number, r: OvertimeRules): { tier1: number; tier2: number } {
  return {
    tier1: Math.max(0, Math.min(worked, r.ot_tier1_limit_min) - r.weekly_target_min),
    tier2: Math.max(0, worked - Math.max(r.ot_tier1_limit_min, r.weekly_target_min)),
  };
}

/** Écart réalisé − prévu, en minutes. */
export function balance(worked: number, scheduled: number): number {
  return worked - scheduled;
}
