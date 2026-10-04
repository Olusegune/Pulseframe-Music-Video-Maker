import { describe, expect, it } from "vitest";
import { moveAt } from "../overlayMotion";

describe("overlay movement in the player", () => {
  it("starts offset and settles exactly where the layer is placed", () => {
    expect(moveAt("rise", 1, 1, 5, 0.4)).toEqual({ dx: 0, dy: 7, k: 1 });          // starts 7% of the frame lower
    expect(moveAt("rise", 5, 1, 5, 0.4).dy).toBe(0);
    expect(moveAt("drop", 1, 1, 5, 0.4).dy).toBe(-7);
    expect(moveAt("slide_left", 1, 1, 5, 0.4).dx).toBe(14);
    expect(moveAt("slide_right", 1, 1, 5, 0.4).dx).toBe(-14);
    expect(moveAt("slide_left", 3, 1, 5, 0.4)).toEqual({ dx: 0, dy: 0, k: 1 });
  });
  it("eases out: most of the move happens early", () => {
    const m = moveAt("rise", 1.3, 1, 5, 0.4);                                      // a quarter of the way through a 1.2 s move
    expect(m.dy).toBeGreaterThan(0);
    expect(m.dy).toBeLessThan(3.2);
  });
  it("zooms from the same sizes the export uses", () => {
    expect(moveAt("zoom_in", 1, 1, 5, 0.4).k).toBeCloseTo(0.82);
    expect(moveAt("zoom_out", 1, 1, 5, 0.4).k).toBeCloseTo(1.18);
    expect(moveAt("zoom_in", 4, 1, 5, 0.4).k).toBeCloseTo(1);
    expect(moveAt("pushin", 5, 1, 5, 0.4).k).toBeCloseTo(1.08);
  });
  it("does nothing for a fade or an unknown name", () => {
    expect(moveAt("fade", 1, 1, 5, 0.4)).toEqual({ dx: 0, dy: 0, k: 1 });
    expect(moveAt(undefined, 1, 1, 5, 0.4)).toEqual({ dx: 0, dy: 0, k: 1 });
  });
});
