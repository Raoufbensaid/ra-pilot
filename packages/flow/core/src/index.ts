/**
 * Règles de Ra Flow partagées par l'écran et les tests. La base rejoue les
 * mêmes règles (flow.matches, flow.valid_actions) : elle reste la référence.
 * Un flux = un déclencheur, des conditions (toutes vraies), des étapes.
 */

export type Op = "eq" | "neq" | "gt" | "lt" | "contains" | "in";
export interface Condition {
  field: string;
  op: Op;
  value: string;
}

export type Action =
  | { type: "notify"; to: string; title: string; body?: string }
  | { type: "wait"; minutes: number }
  | { type: "approval"; role: "manager" | "admin"; title: string }
  | {
      type: "create_task";
      project_id: string;
      title: string;
      assignee?: string;
      due_in_days?: number;
    }
  | {
      type: "create_ticket";
      subject: string;
      body: string;
      priority?: "low" | "normal" | "high" | "urgent";
    }
  | { type: "log"; message: string };

export interface Workflow {
  trigger: string;
  conditions: Condition[];
  actions: Action[];
}

export const OPS: Op[] = ["eq", "neq", "gt", "lt", "contains", "in"];
export const ACTION_TYPES = [
  "notify",
  "wait",
  "approval",
  "create_task",
  "create_ticket",
  "log",
] as const;
export const MAX_ACTIONS = 20;

/** Événements publiés par les apps (Ra Pilot les range dans pilot.events). */
export const EVENTS: { kind: string; app: string; fields: string[] }[] = [
  {
    kind: "support.ticket_created",
    app: "support",
    fields: ["number", "category", "priority", "channel"],
  },
  { kind: "support.ticket_solved", app: "support", fields: ["number"] },
  { kind: "support.customer_replied", app: "support", fields: ["number"] },
  { kind: "support.rated", app: "support", fields: ["number", "score"] },
  { kind: "project.created", app: "project", fields: ["code", "name"] },
  { kind: "project.task_done", app: "project", fields: ["project_id", "title", "milestone"] },
  { kind: "stock.low", app: "stock", fields: ["sku", "name", "qty", "min_qty"] },
  { kind: "achats.order_sent", app: "achats", fields: ["number", "total_cents"] },
  { kind: "achats.invoice_paid", app: "achats", fields: ["amount_ht_cents", "supplier_id"] },
  { kind: "expense.approved", app: "expense", fields: ["user_id", "total_cents", "title"] },
  { kind: "expense.reimbursed", app: "expense", fields: ["user_id", "total_cents"] },
  { kind: "rh.leave_approved", app: "rh", fields: ["employee_id", "start_date"] },
  { kind: "rh.departure", app: "rh", fields: ["end_date"] },
  { kind: "planning.published", app: "planning", fields: ["from", "to", "count"] },
  { kind: "time.week_approved", app: "time", fields: ["user_id", "week_start"] },
  { kind: "time.in", app: "time", fields: ["user_id"] },
  { kind: "time.out", app: "time", fields: ["user_id"] },
];
export const TRIGGERS = ["manual", "daily", ...EVENTS.map((e) => e.kind)];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (v: unknown, max: number) =>
  typeof v === "string" && v.trim().length >= 1 && v.length <= max;

function validAction(a: Action): boolean {
  switch (a.type) {
    case "notify":
      return (
        text(a.title, 200) &&
        (/^role:(member|manager|admin)$/.test(a.to) ||
          a.to === "actor" ||
          (a.to.startsWith("user:") && UUID.test(a.to.slice(5))))
      );
    case "wait":
      return Number.isInteger(a.minutes) && a.minutes >= 1 && a.minutes <= 43200;
    case "approval":
      return (a.role === "manager" || a.role === "admin") && text(a.title, 200);
    case "create_task":
      return (
        UUID.test(a.project_id) &&
        text(a.title, 300) &&
        (a.assignee === undefined || UUID.test(a.assignee))
      );
    case "create_ticket":
      return text(a.subject, 300) && text(a.body, 5000);
    case "log":
      return text(a.message, 500);
    default:
      return false;
  }
}

/** Codes d'erreur (vide si le flux est valide). */
export function validateWorkflow(w: Workflow): string[] {
  const errors: string[] = [];
  if (!TRIGGERS.includes(w.trigger)) errors.push("invalid_trigger");
  if (
    w.conditions.length > 10 ||
    w.conditions.some(
      (c) => !/^[a-z_]{1,40}$/.test(c.field) || !OPS.includes(c.op) || c.value.length > 200,
    )
  ) {
    errors.push("invalid_condition");
  }
  if (!w.actions.length) errors.push("no_actions");
  if (w.actions.length > MAX_ACTIONS || w.actions.some((a) => !validAction(a)))
    errors.push("invalid_action");
  return errors;
}

/** Vrai si toutes les conditions sont remplies par les données de l'événement. */
export function matchesConditions(
  conditions: Condition[],
  payload: Record<string, unknown>,
): boolean {
  return conditions.every((c) => {
    const raw = payload[c.field];
    if (raw === undefined || raw === null) return false;
    const v = typeof raw === "string" ? raw : JSON.stringify(raw);
    switch (c.op) {
      case "eq":
        return v === c.value;
      case "neq":
        return v !== c.value;
      case "gt":
      case "lt": {
        const a = Number(v);
        const b = Number(c.value);
        if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
        return c.op === "gt" ? a > b : a < b;
      }
      case "contains":
        return v.toLowerCase().includes(c.value.toLowerCase());
      case "in":
        return c.value
          .split(",")
          .map((x) => x.trim())
          .includes(v);
      default:
        return false;
    }
  });
}

/** Remplace {{champ}} par la valeur de l'événement. */
export function render(template: string, payload: Record<string, unknown>): string {
  return template.replace(/\{\{([a-z_]{1,40})\}\}/g, (_, k: string) => {
    const v = payload[k];
    return v === undefined || v === null ? "" : typeof v === "string" ? v : JSON.stringify(v);
  });
}

/** Modèles prêts à l'emploi (le projet d'un modèle « tâche » se choisit à l'installation). */
export const TEMPLATES: { id: string; workflow: Workflow }[] = [
  {
    id: "urgent_ticket",
    workflow: {
      trigger: "support.ticket_created",
      conditions: [{ field: "priority", op: "eq", value: "urgent" }],
      actions: [{ type: "notify", to: "role:manager", title: "Demande urgente n° {{number}}" }],
    },
  },
  {
    id: "low_stock",
    workflow: {
      trigger: "stock.low",
      conditions: [],
      actions: [
        { type: "notify", to: "role:manager", title: "Stock bas : {{name}} ({{qty}} restants)" },
        { type: "approval", role: "manager", title: "Commander {{name}} ?" },
        { type: "log", message: "Réassort validé pour {{sku}} : crée la demande dans Ra Achats." },
      ],
    },
  },
  {
    id: "bad_rating",
    workflow: {
      trigger: "support.rated",
      conditions: [{ field: "score", op: "lt", value: "3" }],
      actions: [
        {
          type: "notify",
          to: "role:manager",
          title: "Note basse ({{score}}/5) sur la demande n° {{number}}",
        },
      ],
    },
  },
  {
    id: "milestone_done",
    workflow: {
      trigger: "project.task_done",
      conditions: [{ field: "milestone", op: "eq", value: "true" }],
      actions: [{ type: "notify", to: "role:manager", title: "Jalon atteint : {{title}}" }],
    },
  },
  {
    id: "big_expense",
    workflow: {
      trigger: "expense.approved",
      conditions: [{ field: "total_cents", op: "gt", value: "50000" }],
      actions: [
        { type: "wait", minutes: 1440 },
        {
          type: "notify",
          to: "role:admin",
          title: "Note de frais de plus de 500 € à rembourser : {{title}}",
        },
      ],
    },
  },
  {
    id: "daily_digest",
    workflow: {
      trigger: "daily",
      conditions: [],
      actions: [
        {
          type: "notify",
          to: "role:manager",
          title: "Pense à vérifier les demandes et validations du jour.",
        },
      ],
    },
  },
];
