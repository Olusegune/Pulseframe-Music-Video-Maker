import { describe, expect, it } from "vitest";
import { DIRECTION_ART, HELD_BACK, directionArtUrl } from "../directionArt";

describe("Direction pictures", () => {
  it("every listed picture has its file and every file is listed", () => {
    const files = Object.keys(import.meta.glob("/public/direction-library/presets/*.webp")).map((k) => k.replace("/public/direction-library/presets/", "").replace(".webp", ""));
    expect([...DIRECTION_ART].sort()).toEqual(files.sort());
  });
  it("gives a picture only to a built-in direction that has one, and never to your own", () => {
    expect(directionArtUrl("not-a-direction")).toBeNull();
    expect(directionArtUrl("toString")).toBeNull();
    for (const id of DIRECTION_ART) { expect(directionArtUrl(id)).toMatch(new RegExp(`direction-library/presets/${id}\\.webp$`)); expect(directionArtUrl(id, true)).toBeNull(); }
  });
  it("holds back the direction that needs a cultural review: no picture, drawn from its palette", () => {
    expect([...HELD_BACK]).toEqual(["aboriginal-country"]);
    expect(directionArtUrl("aboriginal-country")).toBeNull();
    expect(DIRECTION_ART.includes("aboriginal-country")).toBe(false);
    expect(DIRECTION_ART).toHaveLength(30);
  });
});
