import { describe, expect, it } from "vitest";
import { recipes } from "./shapePresets";
import { presets } from "./proportions";
import { RECIPE_ART, SCULPT_FILES, START_ART, sculptUrl, unmatched, withoutArt } from "./sculptArt";

describe("the supplied sculptural preset art", () => {
  it("is in the app: every picture the screen can name exists", () => {
    const have = Object.keys(import.meta.glob("/public/art/sculpt/*.png")).map((k) => k.replace("/public", ""));
    for (const f of SCULPT_FILES) expect(have, f).toContain(sculptUrl(f));
    expect(have.length).toBe(SCULPT_FILES.length);            // nothing extra is shipped (the masters and the 512 set stay out of the app)
  });

  it("is mapped to real engine presets, with nothing left over either way", () => {
    expect(unmatched()).toEqual({ art: [], recipes: [], startingPoints: [] });
    for (const id of Object.keys(START_ART)) expect(presets.map((p) => p.id), id).toContain(id);
    for (const id of Object.keys(RECIPE_ART)) expect(recipes.map((r) => r.id), id).toContain(id);
  });

  it("leaves an honest list of starting points that have no picture, and borrows none from a different idea", () => {
    expect(withoutArt().startingPoints).toEqual(["natural", "angular", "rounded", "custom"]);
  });

  it("keeps the engine's own ids: the art never renames a preset", () => {
    expect(RECIPE_ART.model).toBe("pf-proportion-runway-model");          // the engine says model, the picture says runway model
    expect(RECIPE_ART["noir-thin"]).toBe("pf-proportion-gaunt-noir");
  });
});
