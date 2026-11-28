import { describe, expect, it } from "vitest";
import { rehearsal, stripTransaction } from "./rehearse-migration.mjs";

describe("rehearsal", () => {
  it("place la migration et le test dans une seule transaction annulée", () => {
    const sql = rehearsal("create schema budget;", "begin;\nselect 1;\nrollback;\n");
    const lines = sql.split("\n").filter(Boolean);
    expect(lines[0]).toBe("begin;");
    expect(lines.at(-1)).toBe("rollback;");
    expect(lines.filter((l) => l === "begin;")).toHaveLength(1);
    expect(lines.filter((l) => l === "rollback;")).toHaveLength(1);
    expect(sql.indexOf("create schema budget;")).toBeLessThan(sql.indexOf("select 1;"));
  });

  it("ne retire que les lignes begin et rollback du test", () => {
    expect(stripTransaction("BEGIN;\r\n  rollback ;\nselect 'rollback;';")).toBe(
      "select 'rollback;';",
    );
  });
});
