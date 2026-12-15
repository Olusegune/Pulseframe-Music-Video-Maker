import { describe, expect, it } from "vitest";
import { ACTING_ART, ACTING_LEVEL, actingArtUrl } from "../actingArt";

describe("the five acting pictures", () => {
  it("are listed by exact profile id, one file each, and nothing else is bundled", () => {
    const files = Object.keys(import.meta.glob("/public/presets/acting/*.webp")).map((f) => f.split("/").pop()!.replace(".webp", "")).sort();
    expect(files).toEqual([...ACTING_ART].sort());
    expect([...ACTING_ART]).toEqual(["natural", "restrained", "expressive", "dramatic", "energetic"]);
  });
  it("resolve from the app's own files, and not for a label or a scene mode", () => {
    for (const id of ACTING_ART) expect(actingArtUrl(id)).toMatch(new RegExp(`presets/acting/${id}\\.webp$`));
    expect(actingArtUrl("Natural")).toBeNull();
    expect(actingArtUrl("naturalistic")).toBeNull();   // a Scene direction mode, not an acting profile
    expect(actingArtUrl("full")).toBeNull();
  });
  it("keep the size of performance at 2, 1, 3, 4, 5 for natural, restrained, expressive, dramatic, energetic", () => {
    expect(ACTING_ART.map((id) => ACTING_LEVEL[id])).toEqual([2, 1, 3, 4, 5]);
  });
});
