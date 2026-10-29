import { describe, expect, it } from "vitest";
import { effectiveLook, styleChangedSince } from "../styleStale";

describe("a shot made in an earlier style is marked, never re-rendered", () => {
  const take = (look: string | null | undefined, over = {}) => ({ state: "ready", kind: "video", look, ...over });
  it("is false when every finished take matches the film's look", () => {
    expect(styleChangedSince([take("noir"), take("noir")], "noir")).toBe(false);
  });
  it("is true when a finished video take was made in another look", () => {
    expect(styleChangedSince([take("noir"), take("anime")], "noir")).toBe(true);
  });
  it("ignores pictures, unfinished and failed takes, and takes that did not record a look", () => {
    expect(styleChangedSince([take("anime", { kind: "image" }), take("anime", { state: "failed" }), take("anime", { state: "running" }), take(undefined), take(null)], "noir")).toBe(false);
  });
  it("is false for a shot with no takes", () => {
    expect(styleChangedSince([], "noir")).toBe(false);
  });
});

describe("the look a shot is played in", () => {
  const own = { shots: { "S06-02": "anime" }, scenes: [{ scene: 6, style: "live-action" }, { scene: 1, style: null }] };
  it("is the shot's own look, then its scene's, then the film's", () => {
    expect(effectiveLook(own, "S06-02", 6, "noir")).toBe("anime");
    expect(effectiveLook(own, "S06-03", 6, "noir")).toBe("live-action");
    expect(effectiveLook(own, "S01-01", 1, "noir")).toBe("noir");
    expect(effectiveLook(null, "S01-01", 1, "noir")).toBe("noir");
  });
  it("marks a take made before the shot got its own look", () => {
    expect(styleChangedSince([{ state: "ready", kind: "video", look: "noir" }], effectiveLook(own, "S06-02", 6, "noir"))).toBe(true);
  });
});
