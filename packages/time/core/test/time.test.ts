import { describe, expect, it } from "vitest";
import { allowedActions, balance, liveWorked, overtimeSplit, stateAfter } from "../src";

const RULES = { weekly_target_min: 2100, ot_tier1_limit_min: 2580 };

describe("pointage", () => {
  it("propose les bonnes actions selon l'état", () => {
    expect(allowedActions("off")).toEqual(["in"]);
    expect(allowedActions("working")).toEqual(["break_start", "out"]);
    expect(allowedActions("break")).toEqual(["break_end"]);
  });

  it("déduit l'état du dernier pointage", () => {
    expect(stateAfter(undefined)).toBe("off");
    expect(stateAfter("in")).toBe("working");
    expect(stateAfter("break_end")).toBe("working");
    expect(stateAfter("break_start")).toBe("break");
    expect(stateAfter("out")).toBe("off");
  });

  it("ajoute la période en cours au temps déjà compté", () => {
    const punches = [
      { kind: "in" as const, at: "2026-12-01T08:00:00Z" },
      { kind: "break_start" as const, at: "2026-12-01T12:00:00Z" },
      { kind: "break_end" as const, at: "2026-12-01T12:30:00Z" },
    ];
    expect(liveWorked(punches, new Date("2026-12-01T14:00:00Z"))).toBe(240 + 90);
    expect(liveWorked(punches.slice(0, 2), new Date("2026-12-01T14:00:00Z"))).toBe(240);
    expect(liveWorked([], new Date())).toBe(0);
  });
});

describe("heures supplémentaires", () => {
  it("répartit au-delà de 35 h, puis au-delà de 43 h", () => {
    expect(overtimeSplit(2700, RULES)).toEqual({ tier1: 480, tier2: 120 });
    expect(overtimeSplit(2400, RULES)).toEqual({ tier1: 300, tier2: 0 });
    expect(overtimeSplit(2000, RULES)).toEqual({ tier1: 0, tier2: 0 });
  });

  it("compare le réalisé au prévu", () => {
    expect(balance(495, 480)).toBe(15);
    expect(balance(400, 480)).toBe(-80);
  });
});
