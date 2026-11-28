import { findApp } from "@ra/apps";
import type { Accent } from "@ra/ui";

/** Couleur de Ra Budget (vert), lue dans le catalogue des apps. */
export const budgetAccent: Accent = (() => {
  const app = findApp("budget");
  if (!app) throw new Error("Ra Budget absent du catalogue des apps");
  return app.accent;
})();
