import { describe, expect, it } from "vitest";
import { idlePreview } from "../idlePreview";
import { stageLine, goldenSteps } from "../GoldenStrip";

const shots = [{ id: "S01-01" }, { id: "S01-02" }, { id: "S02-01" }];
const media = new Map([["S01-02", { id: "S01-02", keyframe: "keyframes/a.png" }], ["S02-01", { id: "S02-01", preview: "stills/b.png", preview_kind: "image" }]]);

describe("the viewer when nothing is playing", () => {
  it("shows the selected shot's picture, labelled by what it is", () => {
    expect(idlePreview(shots, media, "S02-01", false, false)).toEqual({ id: "S02-01", src: "stills/b.png", what: "still" });
    expect(idlePreview(shots, media, "S01-02", false, false)).toEqual({ id: "S01-02", src: "keyframes/a.png", what: "keyframe" });
  });
  it("falls back to the first shot that has a picture, and to nothing when none does", () => {
    expect(idlePreview(shots, media, "S01-01", false, false)?.id).toBe("S01-02");
    expect(idlePreview(shots, media, null, false, false)?.id).toBe("S01-02");
    expect(idlePreview(shots, new Map(), null, false, false)).toBeNull();
  });
  it("never replaces a playing film or a shot that is under the playhead", () => {
    expect(idlePreview(shots, media, "S01-02", true, false)).toBeNull();
    expect(idlePreview(shots, media, "S01-02", false, true)).toBeNull();
  });
});

describe("the one-line production stage", () => {
  const base = { hasSong: true, shots: shots, keyframes: { "S01-01": "k.png" }, videoReady: new Set<string>(), pending: 0, people: { total: 2, withPicture: 2 }, exported: false };
  it("names the current stage with its count and the next step", () => {
    const { steps, next } = goldenSteps(base);
    expect(stageLine(steps, next)).toEqual({ stage: "Keyframes 1/3", next: "Keyframes" });
  });
  it("says Finished when every step is done", () => {
    const { steps, next } = goldenSteps({ ...base, keyframes: { "S01-01": "a", "S01-02": "b", "S02-01": "c" }, videoReady: new Set(["S01-01", "S01-02", "S02-01"]), exported: true });
    expect(stageLine(steps, next)).toEqual({ stage: "Finished", next: "" });
  });
});
