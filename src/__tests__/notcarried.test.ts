import { describe, expect, it } from "vitest";
import { notCarried } from "../paths";

describe("what a packed project does not carry", () => {
  it("says nothing when everything travels", () => expect(notCarried([])).toBe(""));
  it("names the first five and counts the rest", () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({ what: "installed font", name: `F${i}.ttf` }));
    expect(notCarried(rows)).toContain("installed font (F0.ttf)");
    expect(notCarried(rows)).toContain("and 2 more");
  });
});
