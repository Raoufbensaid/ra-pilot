import type { Priority } from "@ra/support-core";

type Tone = "neutral" | "warning" | "ok" | "danger" | "accent";

export const PRIORITY_TONE: Record<Priority, Tone> = {
  low: "neutral",
  normal: "neutral",
  high: "warning",
  urgent: "danger",
};
export const SLA_TONE: Record<"ok" | "soon" | "breached" | "met" | "none", Tone> = {
  ok: "neutral",
  soon: "warning",
  breached: "danger",
  met: "ok",
  none: "neutral",
};
