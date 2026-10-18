import { describe, expect, it } from "vitest";
import { kfLine, kfStatus, kfSummary, kfToMake, type KfOptions } from "../kfBoardLogic";

const o = (p: Partial<KfOptions>): KfOptions => ({ chosen: null, options: [], active: 0, failed: 0, ...p });
const pic = { job: "j", image: "a.png", rejected: false, check: null };

describe("keyframe board", () => {
  it("names the state of each shot", () => {
    expect(kfStatus(undefined)).toBe("missing");
    expect(kfStatus(o({ failed: 1 }))).toBe("failed");
    expect(kfStatus(o({ options: [pic] }))).toBe("choose");
    expect(kfStatus(o({ options: [{ ...pic, rejected: true }] }))).toBe("missing");
    expect(kfStatus(o({ active: 2, failed: 1 }))).toBe("rendering");
    expect(kfStatus(o({ chosen: "a.png", options: [pic] }))).toBe("approved");
    expect(kfStatus(o({ chosen: "a.png" }), true)).toBe("locked");
  });
  it("counts and says where it stands", () => {
    const opts = { a: o({ chosen: "x" }), b: o({ options: [pic] }), c: o({ failed: 1 }), d: undefined };
    const s = kfSummary(["a", "b", "c", "d"], opts);
    expect(s).toMatchObject({ approved: 1, choose: 1, failed: 1, missing: 1, done: 1, total: 4 });
    expect(kfLine(s)).toBe("1 of 4 approved · 1 ready to choose · 1 failed · 1 not made yet");
  });
  it("only remakes what has nothing usable, never an approved or locked shot", () => {
    const opts = { a: o({ chosen: "x" }), b: o({ options: [pic] }), c: o({ failed: 1 }), d: undefined, e: o({ chosen: "y" }) };
    expect(kfToMake(["a", "b", "c", "d", "e"], opts, new Set(["e"]))).toEqual(["c", "d"]);
    expect(kfToMake(["a", "b", "c", "d"], opts, new Set(), true)).toEqual(["c"]);
  });
});
