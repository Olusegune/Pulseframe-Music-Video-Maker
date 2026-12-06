import { describe, expect, it } from "vitest";
import { recipes, shapePresets } from "./shapePresets";
import { RECIPE_ART, SCULPT_FILES, TRAIT_ART, sculptUrl, unmatched } from "./sculptArt";

describe("the supplied sculptural preset art", () => {
  it("is in the app: every picture the screen can name exists", () => {
    const have = Object.keys(import.meta.glob("/public/art/sculpt/*.png")).map((k) => k.replace("/public", ""));
    for (const f of SCULPT_FILES) expect(have, f).toContain(sculptUrl(f));
    expect(have.length).toBe(SCULPT_FILES.length);            // nothing extra is shipped (the masters and the 512 set stay out of the app)
  });

  it("is mapped to real engine presets, with nothing left over either way", () => {
    expect(unmatched()).toEqual({ art: [], recipes: [], wholeBody: [] });
    for (const id of Object.keys(RECIPE_ART)) expect(recipes.map((r) => r.id), id).toContain(id);
    for (const id of Object.keys(TRAIT_ART)) expect(shapePresets.find((p) => p.id === id)?.group, id).toBe("whole");
  });

  it("keeps the engine's own ids: the art never renames a preset", () => {
    expect(RECIPE_ART.model).toBe("pf-proportion-runway-model");          // the engine says model, the picture says runway model
    expect(RECIPE_ART["noir-thin"]).toBe("pf-proportion-gaunt-noir");
    expect(TRAIT_ART["tiny-head"]).toBe("pf-proportion-small-head");
    expect(TRAIT_ART["long-limbed"]).toBe("pf-proportion-long-limbs");
  });
});
