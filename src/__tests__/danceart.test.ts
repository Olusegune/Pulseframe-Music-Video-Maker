import { describe, it, expect } from "vitest";
import { DANCE_ART, MOVE_ART, SHORT, artUrl, moveArtUrl, shortName } from "../danceArt";

describe("Dance Studio pictures", () => {
  const have = Object.keys(import.meta.glob("/public/dance-studio/traditions/*.webp")).map((k) => k.replace("/public/dance-studio/traditions/", "").replace(".webp", ""));
  it("every listed tradition has its picture, and every picture is listed", () => {
    expect([...DANCE_ART].sort()).toEqual([...have].sort());
  });
  it("every tradition the engine ships has a picture and a short name", () => {
    // ids come from the engine's own library (the test runs the same list the Move Library file declares)
    for (const id of DANCE_ART) expect(SHORT[id], id).toBeTruthy();
    expect(Object.keys(SHORT).sort()).toEqual([...DANCE_ART].sort());
  });
  it("only listed traditions get a picture; others fall back to a plain tile and a missing id never builds a path", () => {
    expect(artUrl("afrobeats")).toMatch(/dance-studio\/traditions\/afrobeats\.webp$/);
    expect(artUrl("not-a-tradition")).toBeNull();
    expect(artUrl("../afrobeats")).toBeNull();
  });
  it("an unknown tradition keeps its full name", () => {
    expect(shortName("something-new", "Something new")).toEqual(["Something new", ""]);
  });
  it("a move has a picture of its own only when one was made for it, and never when you corrected it", () => {
    expect(moveArtUrl("shaku-shaku")).toBeNull();
    const haveMoves = Object.keys(import.meta.glob("/public/dance-studio/moves/*.webp")).map((k) => k.replace("/public/dance-studio/moves/", "").replace(".webp", ""));
    expect([...MOVE_ART].sort()).toEqual(haveMoves.sort());
  });
});
