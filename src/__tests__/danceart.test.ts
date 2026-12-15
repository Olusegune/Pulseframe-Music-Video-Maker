import { describe, it, expect } from "vitest";
import { DANCE_ART, SHORT, artUrl, shortName } from "../danceArt";

describe("Dance Studio pictures", () => {
  it("every listed tradition has its picture in public/art/dance", () => {
    const have = Object.keys(import.meta.glob("/public/art/dance/*.webp")).map((k) => k.replace("/public", ""));
    for (const id of DANCE_ART) expect(have, id).toContain(`/art/dance/${id}.webp`);
  });
  it("only listed traditions get a picture; others fall back to a plain tile", () => {
    expect(artUrl("afrobeats")).toBe("/art/dance/afrobeats.webp");
    expect(artUrl("house-club")).toBeNull();
  });
  it("every tradition listed has a short name, and an unknown one keeps its full name", () => {
    for (const id of DANCE_ART) expect(SHORT[id], id).toBeTruthy();
    expect(shortName("something-new", "Something new")).toEqual(["Something new", ""]);
  });
});
