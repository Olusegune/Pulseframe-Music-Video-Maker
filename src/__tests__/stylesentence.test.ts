import { describe, expect, it } from "vitest";
import { styleSentence, type StyleStatus } from "../KeyframeTools";

const s = (p: Partial<StyleStatus>): StyleStatus => ({ scored: 0, keyframes: 0, drifting: [], threshold: 7, scores: {}, remake_shots: [], remake_usd: 0, ...p });

describe("styleSentence", () => {
  it("says so when nothing is checked", () => { expect(styleSentence(null)).toBe("Not checked yet."); expect(styleSentence(s({}))).toBe("Not checked yet."); });
  it("is glad when nothing drifts", () => { expect(styleSentence(s({ scored: 28, drifting: [] }))).toBe("All 28 checked keyframes wear the film's look."); });
  it("names the worst few", () => {
    const t = styleSentence(s({ scored: 28, drifting: ["S1", "S2", "S3", "S4", "S5", "S6", "S7"] }));
    expect(t).toContain("7 of 28");
    expect(t).toContain("S1, S2, S3, S4, S5, S6, …");
  });
});
