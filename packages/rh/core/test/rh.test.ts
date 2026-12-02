import { describe, expect, it } from "vitest";
import { easter, frenchHolidays, isHoliday, probationStatus, workingDays } from "../src";

describe("jours fériés français", () => {
  it("calcule Pâques", () => {
    expect(easter(2026)).toBe("2026-04-05");
    expect(easter(2027)).toBe("2027-03-28");
  });

  it("liste les 11 jours fériés de l'année", () => {
    const h = frenchHolidays(2026);
    expect(h).toHaveLength(11);
    expect(h).toContain("2026-04-06"); // lundi de Pâques
    expect(h).toContain("2026-05-14"); // Ascension
    expect(h).toContain("2026-05-25"); // lundi de Pentecôte
    expect(h).toContain("2026-12-25");
    expect(isHoliday("2026-07-14")).toBe(true);
    expect(isHoliday("2026-07-15")).toBe(false);
  });
});

describe("jours ouvrés d'un congé", () => {
  it("compte du lundi au vendredi, sans les jours fériés", () => {
    // Du lundi 4 mai au vendredi 8 mai 2026 : le 8 mai est férié.
    expect(workingDays("2026-05-04", "2026-05-08")).toBe(4);
    // Un week-end seul ne compte pas.
    expect(workingDays("2026-05-09", "2026-05-10")).toBe(0);
  });

  it("retire une demi-journée au début ou à la fin", () => {
    expect(workingDays("2026-06-01", "2026-06-05", { halfStart: true })).toBe(4.5);
    expect(workingDays("2026-06-01", "2026-06-05", { halfStart: true, halfEnd: true })).toBe(4);
    expect(workingDays("2026-06-01", "2026-06-01", { halfStart: true })).toBe(0.5);
  });

  it("refuse une fin avant le début", () => {
    expect(workingDays("2026-06-05", "2026-06-01")).toBe(0);
  });
});

describe("période d'essai", () => {
  it("signale la fin proche ou dépassée", () => {
    expect(probationStatus("2026-12-20", "2026-12-01")).toBe("ending");
    expect(probationStatus("2027-03-01", "2026-12-01")).toBe("running");
    expect(probationStatus("2026-11-20", "2026-12-01")).toBe("over");
    expect(probationStatus(null, "2026-12-01")).toBe("none");
  });
});
