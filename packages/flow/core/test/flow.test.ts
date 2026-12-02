import { describe, expect, it } from "vitest";
import { EVENTS, matchesConditions, TEMPLATES, validateWorkflow } from "../src";

describe("conditions (mêmes règles que la base)", () => {
  const payload = { priority: "urgent", total_cents: 12000, title: "Écran cassé", tags: ["a"] };

  it("compare texte et nombres", () => {
    expect(matchesConditions([{ field: "priority", op: "eq", value: "urgent" }], payload)).toBe(
      true,
    );
    expect(matchesConditions([{ field: "priority", op: "neq", value: "urgent" }], payload)).toBe(
      false,
    );
    expect(matchesConditions([{ field: "total_cents", op: "gt", value: "10000" }], payload)).toBe(
      true,
    );
    expect(matchesConditions([{ field: "total_cents", op: "lt", value: "10000" }], payload)).toBe(
      false,
    );
    expect(matchesConditions([{ field: "title", op: "contains", value: "cassé" }], payload)).toBe(
      true,
    );
    expect(
      matchesConditions([{ field: "priority", op: "in", value: "high, urgent" }], payload),
    ).toBe(true);
  });

  it("exige toutes les conditions, et un champ absent ne passe jamais", () => {
    expect(matchesConditions([], payload)).toBe(true);
    expect(
      matchesConditions(
        [
          { field: "priority", op: "eq", value: "urgent" },
          { field: "missing", op: "neq", value: "x" },
        ],
        payload,
      ),
    ).toBe(false);
    expect(matchesConditions([{ field: "title", op: "gt", value: "1" }], payload)).toBe(false);
  });
});

describe("validation d'un flux", () => {
  it("accepte un flux complet", () => {
    expect(
      validateWorkflow({
        trigger: "support.ticket_created",
        conditions: [{ field: "priority", op: "eq", value: "urgent" }],
        actions: [
          { type: "notify", to: "role:manager", title: "Urgent" },
          { type: "wait", minutes: 30 },
          { type: "approval", role: "manager", title: "Valider ?" },
          {
            type: "create_task",
            project_id: "00000000-0000-4000-a000-000000000001",
            title: "Rappeler",
          },
        ],
      }),
    ).toEqual([]);
  });

  it("refuse déclencheur inconnu, action inconnue, attente hors bornes, flux vide", () => {
    expect(
      validateWorkflow({
        trigger: "x.y",
        conditions: [],
        actions: [{ type: "notify", to: "role:manager", title: "a" }],
      }),
    ).toContain("invalid_trigger");
    expect(
      validateWorkflow({
        trigger: "manual",
        conditions: [],
        actions: [{ type: "shell", cmd: "rm" } as never],
      }),
    ).toContain("invalid_action");
    expect(
      validateWorkflow({
        trigger: "manual",
        conditions: [],
        actions: [{ type: "wait", minutes: 0 }],
      }),
    ).toContain("invalid_action");
    expect(validateWorkflow({ trigger: "manual", conditions: [], actions: [] })).toContain(
      "no_actions",
    );
  });
});

describe("catalogue", () => {
  it("chaque modèle est valide et vise un déclencheur connu", () => {
    for (const tpl of TEMPLATES) {
      expect(validateWorkflow(tpl.workflow), tpl.id).toEqual([]);
    }
    expect(EVENTS.some((e) => e.kind === "stock.low")).toBe(true);
  });
});
