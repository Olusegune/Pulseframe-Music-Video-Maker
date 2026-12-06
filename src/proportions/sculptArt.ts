import { presets } from "./proportions";
import { recipes, shapePresets } from "./shapePresets";

/** The sculptural illustrations supplied for the shape presets (public/art/sculpt, the 256 px set). They are decoration: a picture of the kind of shape a preset gives, not a measurement, not a picture of the
 *  character, never saved with a project and never sent to a model. The art has its own ids; this table says which engine preset each one stands for, so no engine id is renamed to match a picture.
 *  An engine preset with no picture is simply shown without one. */
export const SCULPT_FILES = [
  "pf-proportion-cartoon-villain", "pf-proportion-brute", "pf-proportion-imp", "pf-proportion-gentle-giant", "pf-proportion-runway-model", "pf-proportion-sidekick", "pf-proportion-gaunt-noir", "pf-proportion-elder",
  "pf-proportion-big-head", "pf-proportion-small-head", "pf-proportion-chibi", "pf-proportion-long-limbs", "pf-proportion-giant", "pf-proportion-stocky", "pf-control-presets",
] as const;
export type SculptFile = (typeof SCULPT_FILES)[number];

/** Character types (a recipe of several shape presets): engine recipe id -> art. */
export const RECIPE_ART: Readonly<Record<string, SculptFile>> = {
  "cartoon-villain": "pf-proportion-cartoon-villain", brute: "pf-proportion-brute", imp: "pf-proportion-imp", "gentle-giant": "pf-proportion-gentle-giant",
  model: "pf-proportion-runway-model", sidekick: "pf-proportion-sidekick", "noir-thin": "pf-proportion-gaunt-noir", elder: "pf-proportion-elder",
};

/** Whole-body shape presets: engine preset id -> art. */
export const TRAIT_ART: Readonly<Record<string, SculptFile>> = {
  "big-head": "pf-proportion-big-head", "tiny-head": "pf-proportion-small-head", chibi: "pf-proportion-chibi", "long-limbed": "pf-proportion-long-limbs", giant: "pf-proportion-giant", stocky: "pf-proportion-stocky",
  fashion: "pf-proportion-runway-model",          // Fashion-tall: the same tall, long-necked, long-legged shape as the Runway model picture
};

/** Starting points (the list at the top of the tab): engine starting point id -> art, only where the picture is the same idea. Large-headed is the Big head picture, Long-limbed the Long limbs picture,
 *  Compact (short and sturdy) the Stocky picture, Elongated (tall and slender, a fashion illustration) the Runway model picture. */
export const START_ART: Readonly<Record<string, SculptFile>> = {
  "large-headed": "pf-proportion-big-head", "long-limbed": "pf-proportion-long-limbs", compact: "pf-proportion-stocky", elongated: "pf-proportion-runway-model",
};

export const sculptUrl = (f: SculptFile) => `/art/sculpt/${f}.png`;

/** What the table cannot place: art ids with no engine preset, and engine character types with no art. Both lists are meant to be empty; a test says so. */
export function unmatched(): { art: string[]; recipes: string[]; wholeBody: string[]; startingPoints: string[] } {
  const used = new Set<string>([...Object.values(RECIPE_ART), ...Object.values(TRAIT_ART), ...Object.values(START_ART)]);
  return {
    art: SCULPT_FILES.filter((f) => f !== "pf-control-presets" && !used.has(f)),
    recipes: recipes.filter((r) => !(r.id in RECIPE_ART)).map((r) => r.id),
    wholeBody: Object.keys(TRAIT_ART).filter((id) => !shapePresets.some((p) => p.id === id)),
    startingPoints: Object.keys(START_ART).filter((id) => !presets.some((p) => p.id === id)),
  };
}

/** The engine presets that have no picture, and so are shown without one: no art was supplied for them and none is borrowed from a different idea. */
export function withoutArt(): { startingPoints: string[]; shapeTraits: string[] } {
  return { startingPoints: presets.filter((p) => !(p.id in START_ART)).map((p) => p.id), shapeTraits: shapePresets.filter((p) => !(p.id in TRAIT_ART)).map((p) => p.id) };
}
