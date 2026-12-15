import { describe, expect, it } from "vitest";
import { DIRECTION_ART, directionArtUrl } from "../directionArt";

describe("Direction pictures", () => {
  it("every listed picture has its file and every file is listed", () => {
    const files = Object.keys(import.meta.glob("/public/directions/*.webp")).map((k) => k.replace("/public/directions/", "").replace(".webp", ""));
    expect([...DIRECTION_ART].sort()).toEqual(files.sort());
  });
  it("gives a picture only to a built-in direction that has one, and never to your own", () => {
    expect(directionArtUrl("not-a-direction")).toBeNull();
    expect(directionArtUrl("toString")).toBeNull();
    for (const id of DIRECTION_ART) { expect(directionArtUrl(id)).toMatch(new RegExp(`directions/${id}\\.webp$`)); expect(directionArtUrl(id, true)).toBeNull(); }
  });
});
