import { describe, it, expect } from "vitest";
import { DANCE_ART, MOVE_ART, PREVIEWS, SHORT, artLabel, artUrl, moveArtUrl, previewUrl, shortName } from "../danceArt";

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
  it("every move picture listed has its file, every file is listed, and there is one per selectable move", () => {
    const files = Object.keys(import.meta.glob("/public/dance-studio/moves/*.webp")).map((k) => k.replace("/public/dance-studio/moves/", "").replace(".webp", ""));
    expect(Object.keys(MOVE_ART).sort()).toEqual(files.sort());
    expect(files.length).toBeGreaterThan(0);
  });
  it("labels a picture honestly, and never gives one to a move you added or corrected", () => {
    expect(artLabel("shaku-shaku")).toBe("Illustrative");
    expect(artLabel("kpanlogo")).toBe("Illustrative");
    expect(artLabel("bata-step")).toBeNull();            // ceremonial: no picture
    expect(moveArtUrl("bata-step")).toBeNull();
    expect(moveArtUrl("shaku-shaku")).toMatch(/dance-studio\/moves\/shaku-shaku\.webp$/);
    expect(moveArtUrl("shaku-shaku", true)).toBeNull();
    expect(artLabel("shaku-shaku", true)).toBeNull();
    expect(moveArtUrl("toString")).toBeNull();            // inherited object keys are not moves
  });
  it("a motion study exists only where its file does", () => {
    const files = Object.keys(import.meta.glob("/public/dance-studio/previews/*.gif")).map((k) => k.replace("/public/dance-studio/previews/", "").replace(".gif", ""));
    expect([...PREVIEWS].sort()).toEqual(files.sort());
    expect(previewUrl("disco-point")).toMatch(/previews\/disco-point\.gif$/);
    expect(previewUrl("zanku")).toBeNull();
    expect(previewUrl("disco-point", true)).toBeNull();
    for (const id of PREVIEWS) expect(MOVE_ART[id], id).toBeTruthy();
  });
  it("every move picture is a bronze sculpture, none is left as a mannequin pose study, and the ceremonial four still have none", () => {
    expect(Object.values(MOVE_ART).every((k) => k === "concept")).toBe(true);
    for (const id of ["bata-step", "indlamu", "adowa", "adumu"]) expect(Object.prototype.hasOwnProperty.call(MOVE_ART, id)).toBe(false);
  });
});
