import { describe, expect, it } from "vitest";
import { styleChangedSince } from "../styleStale";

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
