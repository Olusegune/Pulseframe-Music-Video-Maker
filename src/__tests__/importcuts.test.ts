import { describe, expect, it } from "vitest";
import { addCut, kindWords, shotRanges, timeLabel, unsure, type FoundCut } from "../importCuts";

const cut = (frame: number, kind: FoundCut["kind"] = "cut", confidence = 1): FoundCut => ({ frame, kind, confidence });

describe("the shots an imported video is cut into", () => {
  it("makes shots from frame 0, from one cut to the next, to the last frame", () => {
    expect(shotRanges([cut(120), cut(60)], 300)).toEqual([{ from: 0, to: 60 }, { from: 60, to: 120 }, { from: 120, to: 300 }]);
    expect(shotRanges([], 300)).toEqual([{ from: 0, to: 300 }]);
  });
  it("ignores a cut at the very start, at the very end or twice", () => {
    expect(shotRanges([cut(0), cut(300), cut(90), cut(90)], 300)).toEqual([{ from: 0, to: 90 }, { from: 90, to: 300 }]);
  });
  it("covers every frame exactly once", () => {
    const r = shotRanges([cut(10), cut(77), cut(150)], 200);
    expect(r.reduce((n, s) => n + (s.to - s.from), 0)).toBe(200);
    r.slice(1).forEach((s, i) => expect(s.from).toBe(r[i].to));
  });
});

describe("adding a cut by hand", () => {
  it("adds it in order, at a whole frame", () => {
    const r = addCut([cut(60), cut(240)], 5.01, 480);
    expect(r.error).toBeUndefined();
    expect(r.cuts.map((c) => c.frame)).toEqual([60, 120, 240]);
  });
  it("refuses a time outside the video or too close to another cut", () => {
    expect(addCut([], 0.1, 480).error).toMatch(/inside the video/);
    expect(addCut([], 19.9, 480).error).toMatch(/inside the video/);
    expect(addCut([], Number.NaN, 480).error).toMatch(/inside the video/);
    expect(addCut([cut(100)], 4.3, 480).error).toMatch(/too close/);
  });
});

describe("how a cut reads", () => {
  it("shows minutes, seconds and hundredths", () => { expect(timeLabel(0)).toBe("0:00.00"); expect(timeLabel(24 * 75 + 12)).toBe("1:15.50"); });
  it("says what kind of change it is and flags the unsure ones", () => {
    expect(kindWords(cut(1, "dissolve"))).toBe("a dissolve");
    expect(kindWords(cut(1, "dip"))).toBe("a dip to black");
    expect(kindWords(cut(1))).toBe("a hard cut");
    expect(unsure(cut(1, "cut", 0.4))).toBe(true);
    expect(unsure(cut(1, "cut", 0.9))).toBe(false);
  });
});
