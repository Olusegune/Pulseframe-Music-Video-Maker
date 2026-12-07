import { describe, expect, it } from "vitest";
import { shapePresets } from "./shapePresets";
import { TRAIT_FILES, traitArt, unmatchedTraits } from "./traitArt";

describe("the supplied shape trait pictures", () => {
  it("cover all 44 engine traits, one each, with nothing left over either way", () => {
    expect(shapePresets).toHaveLength(44);
    expect(unmatchedTraits()).toEqual({ engine: [], art: [] });
    expect(new Set(Object.values(TRAIT_FILES)).size).toBe(44);
  });
  it("are in the app at both sizes, and nothing else is shipped with them", () => {
    const have = Object.keys(import.meta.glob("/public/art/traits/*/*.png")).map((k) => k.replace("/public", ""));
    for (const id of Object.keys(TRAIT_FILES)) { const a = traitArt(id)!; expect(have, id).toContain(a.src); expect(a.srcSet).toContain("/512/"); expect(have, id).toContain(a.srcSet.split(", ")[1].split(" ")[0]); }
    expect(have).toHaveLength(88);
  });
  it("keep the engine's own ids: the engine says no-neck, the picture says short neck", () => {
    expect(TRAIT_FILES["no-neck"]).toBe("short-neck");
    expect(TRAIT_FILES["wide-eyes"]).toBe("wide-set-eyes");
    expect(traitArt("nothing")).toBeNull();
  });
});
