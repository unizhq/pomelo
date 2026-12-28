import { describe, expect, it } from "vitest";
import { blankLike, isSiteDate, missingAddresses } from "./websiteEntries";

describe("website content helpers", () => {
  it("adds an empty item instead of copying the first one", () => {
    expect(blankLike({ title: "Tender", date: "02-02-2026", links: [{ label: "PDF", url: "x" }, { label: "b", url: "y" }] })).toEqual({
      title: "",
      date: "",
      links: [{ label: "", url: "" }],
    });
  });

  it("counts links with no address", () => {
    expect(missingAddresses([{ url: "a" }, { url: " " }, { url: null }])).toBe(2);
  });

  it("checks the date format the site shows", () => {
    expect(isSiteDate("02-02-2026")).toBe(true);
    expect(isSiteDate("2 Feb 2026")).toBe(false);
  });
});
