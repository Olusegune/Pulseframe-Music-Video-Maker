/** Pictures for the Direction Library (public/direction-library/presets/<direction id>.webp, from the supplied pack's artwork-manifest). Decoration only: never project media, never sent to a model, never a reference.
 *  The engine's library stays the one source of truth for which directions exist; this file only says which of them have a picture. A direction without one (your own, or one added later) is drawn from its palette.
 *  HELD_BACK is a built-in direction whose picture is not shown until its cultural review is done: it is drawn from its palette too. */
export const DIRECTION_ART: readonly string[] = [
  "afrofuturist-epic", "amapiano-house-party", "americana-road", "anime-opening", "black-and-white-poem", "bollywood-spectacle", "brazil-carnival", "cairo-cinema", "caribbean-dancehall", "chinese-wuxia", "flamenco-duende", "french-new-wave", "ghibli-pastoral", "hip-hop-90s", "italian-neorealism", "k-pop-concept", "lagos-nights", "latin-reggaeton", "mexican-magic-realism", "nollywood-melodrama", "nordic-noir", "one-take", "pacific-island", "sahel-golden", "soviet-montage", "stop-motion-handmade", "telenovela-gloss", "thai-dreamlike", "uk-garage-grime", "wong-kar-wai-mood",
];
export const HELD_BACK: readonly string[] = ["aboriginal-country"];

const base = () => (import.meta.env?.BASE_URL ?? "/");
const has = (id: string) => DIRECTION_ART.includes(id);
/** The picture of a built-in direction, or null (your own directions never show one; they are drawn from their palette). Pure. */
export const directionArtUrl = (id: string, custom = false): string | null => (custom || !has(id) ? null : `${base()}direction-library/presets/${id}.webp`);
