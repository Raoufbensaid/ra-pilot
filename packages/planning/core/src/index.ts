/**
 * Règles de Ra Planning partagées par l'écran (la base reste la référence) :
 * durée d'un créneau (nuit comprise), jours d'une période, grille par personne.
 */

export type Mode = "day" | "week" | "month";
export const WARNINGS = ["unavailable", "absent", "over_10h", "short_rest"] as const;
export type Warning = (typeof WARNINGS)[number];

function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Minutes travaillées d'un créneau ; fin avant le début = le lendemain. */
export function shiftMinutes(start: string, end: string, breakMin: number): number {
  const s = toMinutes(start);
  let e = toMinutes(end);
  if (e <= s) e += 24 * 60;
  return Math.max(0, e - s - breakMin);
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function periodDays(mode: Mode, anchor: string): string[] {
  if (mode === "day") return [anchor];
  if (mode === "week") {
    const d = new Date(`${anchor}T00:00:00Z`);
    const monday = addDays(anchor, -((d.getUTCDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }
  const first = `${anchor.slice(0, 8)}01`;
  const out: string[] = [];
  for (let day = first; day.slice(0, 7) === anchor.slice(0, 7); day = addDays(day, 1))
    out.push(day);
  return out;
}

export interface GridShift {
  id: string;
  user_id: string | null;
  day: string;
  start_time: string;
}

export interface GridRow<S extends GridShift> {
  user_id: string | null;
  label: string | null;
  cells: S[][];
}

/** Une ligne par personne (puis « non attribué » s'il y en a), une case par jour. */
export function buildGrid<S extends GridShift>(
  people: { user_id: string; label: string }[],
  shifts: S[],
  days: string[],
): GridRow<S>[] {
  const index = new Map(days.map((d, i) => [d, i]));
  const rows: GridRow<S>[] = people.map((p) => ({
    user_id: p.user_id,
    label: p.label,
    cells: days.map(() => []),
  }));
  const open: GridRow<S> = { user_id: null, label: null, cells: days.map(() => []) };
  for (const s of [...shifts].sort((a, b) => a.start_time.localeCompare(b.start_time))) {
    const i = index.get(s.day);
    if (i === undefined) continue;
    const row = s.user_id ? rows.find((r) => r.user_id === s.user_id) : open;
    row?.cells[i]?.push(s);
  }
  return open.cells.some((c) => c.length > 0) ? [...rows, open] : rows;
}
