import type { ProjectStatus } from "@ra/project-core";

export const PROJECT_TONE: Record<
  ProjectStatus,
  "neutral" | "warning" | "ok" | "danger" | "accent"
> = {
  planning: "neutral",
  active: "accent",
  on_hold: "warning",
  done: "ok",
  cancelled: "neutral",
};
