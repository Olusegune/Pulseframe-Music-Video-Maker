import { describe, expect, it } from "vitest";
import { byRegion, paceLine, traitLines } from "../styleView";
import type { DirectorStyle } from "../api";

const s: DirectorStyle = { id: "x", name: "X", tagline: "Quiet and wide", craft: ["Hold long."], shot_seconds: [4, 9], cutting: "slow", camera: "static", light: "", performance: "still", motifs: ["doors"], look: null };

describe("director style view", () => {
  it("phrases the pace", () => {
    expect(paceLine(s)).toBe("shots of 4-9 seconds, slow");
    expect(paceLine({ ...s, cutting: "" })).toBe("shots of 4-9 seconds");
  });
  it("lists traits and leaves empty ones out", () => {
    const t = traitLines(s);
    expect(t[0]).toBe("Quiet and wide");
    expect(t).toContain("Camera: static");
    expect(t.some((x) => x.startsWith("Light:"))).toBe(false);
    expect(t).toContain("Motifs: doors");
  });
  it("groups by region in first-seen order, sorted by name, with no region under Other", () => {
    const g = byRegion([{ name: "B", region: "Korea" }, { name: "A", region: "Korea" }, { name: "C", region: "Japan" }, { name: "D" }]);
    expect(g.map((x) => x.region)).toEqual(["Korea", "Japan", "Other"]);
    expect(g[0].styles.map((x) => x.name)).toEqual(["A", "B"]);
  });
});
