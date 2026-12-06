import { shapePresets } from "./shapePresets";

/** The sculptural pictures supplied for the 44 shape traits (public/art/traits: 256 px, and 512 px for sharp screens). Decoration only: a picture of the kind of shape, not a measurement,
 *  not a picture of the character, never saved with a project and never sent to a model. The art has its own names; this table says which engine trait each one stands for, so no engine id
 *  is renamed to match a picture. */
export const TRAIT_FILES: Readonly<Record<string, string>> = {
  "big-head": "big-head", "tiny-head": "small-head", chibi: "chibi", "long-limbed": "long-limbs", giant: "giant", stocky: "stocky", heavy: "heavy-set", wiry: "thin-and-wiry", hero: "hero-v-taper",
  pear: "pear-shaped", fashion: "fashion-tall", child: "child-proportions",
  "long-arms": "long-arms", "short-arms": "short-arms", "long-legs": "long-legs", "short-legs": "short-legs", "long-torso": "long-torso", "short-torso": "short-torso",
  "broad-shoulders": "broad-shoulders", "narrow-shoulders": "narrow-shoulders", "wide-hips": "wide-hips", "narrow-hips": "narrow-hips", "long-neck": "long-neck", "no-neck": "short-neck",
  "huge-hands": "huge-hands", "tiny-hands": "tiny-hands", "big-feet": "big-feet", "tiny-feet": "tiny-feet",
  "huge-eyes": "huge-eyes", "small-eyes": "small-eyes", "wide-eyes": "wide-set-eyes", "close-eyes": "close-set-eyes", "long-nose": "long-nose", "button-nose": "button-nose", "strong-jaw": "strong-jaw",
  "pointed-chin": "pointed-chin", "long-face": "long-face", "round-face": "round-face", "big-ears": "big-ears", "pointed-ears": "pointed-ears", "full-lips": "full-lips", "thin-lips": "thin-lips",
  "heavy-brow": "heavy-brow", "high-cheekbones": "high-cheekbones",
};

const url = (file: string, size: 256 | 512) => `/art/traits/${size}/pf-trait-${file}.png`;

/** The picture for an engine trait: the normal one, and the sharper one for high-density screens. Null where there is none. */
export function traitArt(id: string): { src: string; srcSet: string } | null {
  const f = TRAIT_FILES[id];
  return f ? { src: url(f, 256), srcSet: `${url(f, 256)} 1x, ${url(f, 512)} 2x` } : null;
}

/** Engine traits with no picture, and pictures that stand for no engine trait. Both are meant to be empty; a test says so. */
export function unmatchedTraits(): { engine: string[]; art: string[] } {
  return { engine: shapePresets.filter((t) => !(t.id in TRAIT_FILES)).map((t) => t.id), art: Object.keys(TRAIT_FILES).filter((id) => !shapePresets.some((t) => t.id === id)) };
}
