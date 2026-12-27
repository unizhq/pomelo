import { describe, expect, it } from "vitest";
import { latestSemester } from "../src/utils/latestSemester";

describe("latestSemester", () => {
  it("picks the furthest semester, not the first or last listed", () => {
    expect(
      latestSemester(["O21-E1-SEM-2", "O21-E2-SEM-1", "O21-E1-SEM-1"]),
    ).toEqual({ year: "E2", semester: 1 });
  });

  it("reads academic-year ids", () => {
    expect(
      latestSemester(["AY-2023-24-O21-SEM-2", "AY-2024-25-O21-SEM-1"]),
    ).toEqual({ year: "E2", semester: 1 });
  });

  it("returns null when nothing can be placed", () => {
    expect(latestSemester([])).toBeNull();
    expect(latestSemester(["SEM-1"])).toBeNull();
  });
});
