import { describe, expect, it } from "vitest";
import { parseImport, toCsv } from "./dataFile";

describe("database import and export", () => {
  it("round trips commas, quotes, line breaks and formulas", () => {
    const rows = [{ name: 'Rao, "R"\nJunior', note: "=SUM(A1)", score: "-5" }];
    const csv = toCsv(["name", "note", "score"], rows);
    expect(csv).toContain("'=SUM(A1)");
    expect(parseImport("a.csv", csv, ["name", "note", "score"])).toEqual(rows);
  });

  it("leaves empty cells out so defaults apply", () => {
    expect(parseImport("a.csv", "id,name\n,Asha\n", ["id", "name"])).toEqual([{ name: "Asha" }]);
  });

  it("rejects a column the table does not have", () => {
    expect(() => parseImport("a.json", '[{"nope":1}]', ["id"])).toThrow("no column called nope");
  });

  it("rejects a short line", () => {
    expect(() => parseImport("a.csv", "a,b\n1\n", ["a", "b"])).toThrow("Line 2");
  });
});
