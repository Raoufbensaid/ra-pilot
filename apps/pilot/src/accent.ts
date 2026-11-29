import { findApp } from "@ra/apps";
import type { Accent } from "@ra/ui";

/** Couleur du portail Ra Pilot (ardoise), lue dans le catalogue des apps. */
export const pilotAccent: Accent = (() => {
  const app = findApp("pilot");
  if (!app) throw new Error("Ra Pilot absent du catalogue des apps");
  return app.accent;
})();
