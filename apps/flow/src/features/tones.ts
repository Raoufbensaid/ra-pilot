import type { RunStatus } from "./api";

export const RUN_TONE: Record<RunStatus, "neutral" | "warning" | "ok" | "danger" | "accent"> = {
  running: "accent",
  waiting: "warning",
  approval: "warning",
  done: "ok",
  failed: "danger",
  rejected: "neutral",
  skipped: "neutral",
};
