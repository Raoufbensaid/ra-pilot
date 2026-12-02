/**
 * Ra Analytics : comparaison de périodes, points à retenir et réponses aux
 * questions, calculés uniquement à partir des chiffres réels renvoyés par
 * pilot.analytics. Aucune IA payante : des règles lisibles et testées. Quand
 * une donnée manque, on ne l'invente pas (null, ou pas de réponse).
 */

export type Pair = { cur: number; prev: number };
type Snapshot = Record<string, unknown> | null;

export interface AnalyticsData {
  from: string;
  to: string;
  prev_from: string;
  prev_to: string;
  events: Record<string, Pair>;
  sums: Record<string, Pair>;
  worked_min: Pair | null;
  weekly: { week: string; app: string; count: number }[];
  snapshots: Record<string, Snapshot>;
}

export type Unit = "count" | "cents" | "minutes";
export interface Metric {
  key: string;
  app: string;
  unit: Unit;
  cur: number;
  prev: number;
  change: number | null;
  /** Vrai si une hausse est une bonne nouvelle, faux si c'est une mauvaise, null si neutre. */
  upIsGood: boolean | null;
}

export type Preset = "7d" | "30d" | "90d" | "month";

function shift(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function span(from: string, to: string): number {
  return (
    Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1
  );
}

/** Période choisie et période précédente de même durée. */
export function periodOf(
  preset: Preset,
  today: string,
): { from: string; to: string; prevFrom: string; prevTo: string } {
  if (preset === "month") {
    const from = `${today.slice(0, 7)}-01`;
    const prevFrom = shift(from, -1).slice(0, 7).concat("-01");
    const day = Number(today.slice(8));
    const prevLast = shift(from, -1);
    const prevTo = `${prevFrom.slice(0, 7)}-${String(Math.min(day, Number(prevLast.slice(8)))).padStart(2, "0")}`;
    return { from, to: today, prevFrom, prevTo };
  }
  const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
  const from = shift(today, -(days - 1));
  return { from, to: today, prevFrom: shift(from, -days), prevTo: shift(from, -1) };
}

/** Évolution en % (arrondie) ; null si la période précédente vaut 0. */
export function change(cur: number, prev: number): number | null {
  if (!prev) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

const DEFS: {
  key: string;
  app: string;
  unit: Unit;
  event?: string;
  sum?: string;
  upIsGood: boolean | null;
}[] = [
  {
    key: "tickets_created",
    app: "support",
    unit: "count",
    event: "support.ticket_created",
    upIsGood: false,
  },
  {
    key: "tickets_solved",
    app: "support",
    unit: "count",
    event: "support.ticket_solved",
    upIsGood: true,
  },
  { key: "ratings", app: "support", unit: "count", event: "support.rated", upIsGood: null },
  {
    key: "projects_created",
    app: "project",
    unit: "count",
    event: "project.created",
    upIsGood: null,
  },
  { key: "tasks_done", app: "project", unit: "count", event: "project.task_done", upIsGood: true },
  { key: "orders_sent", app: "achats", unit: "count", event: "achats.order_sent", upIsGood: null },
  { key: "orders_cents", app: "achats", unit: "cents", sum: "orders_cents", upIsGood: false },
  {
    key: "invoices_paid_cents",
    app: "achats",
    unit: "cents",
    sum: "invoices_paid_cents",
    upIsGood: null,
  },
  {
    key: "expenses_approved",
    app: "expense",
    unit: "count",
    event: "expense.approved",
    upIsGood: null,
  },
  {
    key: "expenses_cents",
    app: "expense",
    unit: "cents",
    sum: "expense_approved_cents",
    upIsGood: false,
  },
  { key: "leaves_approved", app: "rh", unit: "count", event: "rh.leave_approved", upIsGood: null },
  {
    key: "weeks_approved",
    app: "time",
    unit: "count",
    event: "time.week_approved",
    upIsGood: null,
  },
  { key: "clock_ins", app: "time", unit: "count", event: "time.in", upIsGood: null },
  { key: "plannings", app: "planning", unit: "count", event: "planning.published", upIsGood: null },
  { key: "stock_alerts", app: "stock", unit: "count", event: "stock.low", upIsGood: false },
];

/** Indicateurs présents dans les données (rien n'est ajouté s'il manque). */
export function metrics(data: AnalyticsData): Metric[] {
  const out: Metric[] = [];
  for (const d of DEFS) {
    const pair = d.event ? data.events[d.event] : d.sum ? data.sums[d.sum] : undefined;
    if (!pair || (pair.cur === 0 && pair.prev === 0)) continue;
    out.push({
      key: d.key,
      app: d.app,
      unit: d.unit,
      cur: pair.cur,
      prev: pair.prev,
      change: change(pair.cur, pair.prev),
      upIsGood: d.upIsGood,
    });
  }
  if (data.worked_min && (data.worked_min.cur || data.worked_min.prev)) {
    const w = data.worked_min;
    out.push({
      key: "worked",
      app: "time",
      unit: "minutes",
      cur: w.cur,
      prev: w.prev,
      change: change(w.cur, w.prev),
      upIsGood: null,
    });
  }
  return out;
}

export interface Insight {
  tone: "good" | "bad" | "info";
  key: string;
  params: Record<string, string | number>;
}

const num = (s: Snapshot, k: string): number => {
  const v = s?.[k];
  if (typeof v === "number") return v;
  if (Array.isArray(v)) return v.length;
  return 0;
};

/** Points à retenir : variations nettes (avec assez de volume) et alertes en cours. */
export function insights(data: AnalyticsData): Insight[] {
  const out: Insight[] = [];
  for (const m of metrics(data)) {
    if (m.change === null || Math.abs(m.change) < 25) continue;
    if (m.unit === "count" && Math.max(m.cur, m.prev) < 5) continue;
    const up = m.change > 0;
    const tone = m.upIsGood === null ? "info" : up === m.upIsGood ? "good" : "bad";
    out.push({
      tone,
      key: up ? "rise" : "fall",
      params: { metric: m.key, change: Math.abs(m.change) },
    });
  }
  const s = data.snapshots;
  const alerts: [string, number][] = [
    ["alert_breached", num(s.support ?? null, "breached")],
    ["alert_unassigned", num(s.support ?? null, "unassigned")],
    ["alert_late_tasks", num(s.project ?? null, "late_tasks")],
    ["alert_low_stock", num(s.stock ?? null, "low")],
    ["alert_late_orders", num(s.achats ?? null, "late_orders")],
    ["alert_invoice_mismatch", num(s.achats ?? null, "invoices_mismatch")],
    ["alert_expense_to_approve", num(s.expense ?? null, "to_approve_count")],
    ["alert_leave_pending", num(s.rh ?? null, "pending_leave")],
    ["alert_flow_failed", num(s.flow ?? null, "failed_30d")],
  ];
  for (const [key, count] of alerts)
    if (count > 0) out.push({ tone: "bad", key, params: { count } });
  return out;
}

function normalize(text: string): string {
  return ` ${text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9€]+/g, " ")
    .trim()} `;
}

const TOPICS: { words: string[]; count?: string; cents?: string }[] = [
  { words: ["resolu", "solved", "closed", "ferme"], count: "tickets_solved" },
  { words: ["satisfaction", "csat", "rating", "avis"], count: "ratings" },
  { words: ["demande", "ticket", "support", "request"], count: "tickets_created" },
  { words: ["tache", "task"], count: "tasks_done" },
  { words: ["projet", "project"], count: "projects_created" },
  {
    words: ["note de frais", "notes de frais", "frais", "expense"],
    count: "expenses_approved",
    cents: "expenses_cents",
  },
  { words: ["facture", "invoice"], cents: "invoices_paid_cents" },
  {
    words: ["commande", "achat", "order", "purchase"],
    count: "orders_sent",
    cents: "orders_cents",
  },
  { words: ["conge", "leave", "absence", "vacances"], count: "leaves_approved" },
  { words: ["heure", "hour", "travaill", "worked", "temps de travail"], count: "worked" },
  { words: ["pointage", "clock"], count: "clock_ins" },
  { words: ["feuille de temps", "semaine", "timesheet"], count: "weeks_approved" },
  { words: ["planning", "shift", "horaire"], count: "plannings" },
  { words: ["stock", "rupture", "inventory"], count: "stock_alerts" },
];
const MONEY = [
  "montant",
  "euro",
  "€",
  "amount",
  "cost",
  "cout",
  "depense",
  "spend",
  "total",
  "combien d argent",
];

/** Réponse à une question libre, avec le chiffre réel ; null si on ne sait pas. */
export function answer(
  question: string,
  data: AnalyticsData,
): { metric: string; unit: Unit; cur: number; prev: number; change: number | null } | null {
  const q = normalize(question);
  const has = (w: string) => q.includes(` ${w}`);
  const topic = TOPICS.find((t) => t.words.some(has));
  if (!topic) return null;
  const wantsMoney = MONEY.some(has);
  const key = (wantsMoney && topic.cents) || topic.count || topic.cents;
  const m = metrics(data).find((x) => x.key === key);
  if (!m) return null;
  return { metric: m.key, unit: m.unit, cur: m.cur, prev: m.prev, change: m.change };
}

/** Lignes du fichier CSV (indicateur, période, précédente, évolution). */
export function csvRows(
  data: AnalyticsData,
  label: (key: string) => string,
): (string | number | null)[][] {
  return metrics(data).map((m) => [label(m.key), m.unit, m.cur, m.prev, m.change]);
}

export { span as periodDays };
