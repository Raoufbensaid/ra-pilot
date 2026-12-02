import { describe, expect, it } from "vitest";
import { buildGrid, periodDays, shiftMinutes } from "../src";

describe("durée d'un créneau", () => {
  it("compte la pause et les nuits", () => {
    expect(shiftMinutes("09:00", "17:00", 60)).toBe(420);
    expect(shiftMinutes("22:00", "06:00", 0)).toBe(480);
    expect(shiftMinutes("08:30:00", "12:00:00", 0)).toBe(210);
  });
});

describe("jours affichés", () => {
  it("donne la journée, la semaine (lundi→dimanche) ou le mois", () => {
    expect(periodDays("day", "2026-12-03")).toEqual(["2026-12-03"]);
    const week = periodDays("week", "2026-12-03");
    expect(week).toHaveLength(7);
    expect(week[0]).toBe("2026-11-30");
    expect(periodDays("month", "2026-02-10")).toHaveLength(28);
  });
});

describe("grille du planning", () => {
  it("range les créneaux par personne et par jour, les non attribués à part", () => {
    const grid = buildGrid(
      [{ user_id: "u1", label: "Inès" }],
      [
        { id: "a", user_id: "u1", day: "2026-11-30", start_time: "09:00" },
        { id: "b", user_id: "u1", day: "2026-11-30", start_time: "07:00" },
        { id: "c", user_id: null, day: "2026-12-01", start_time: "10:00" },
      ],
      ["2026-11-30", "2026-12-01"],
    );
    expect(grid.map((r) => r.label)).toEqual(["Inès", null]);
    expect(grid[0]?.cells[0]?.map((s) => s.id)).toEqual(["b", "a"]);
    expect(grid[1]?.cells[1]?.map((s) => s.id)).toEqual(["c"]);
  });
});
