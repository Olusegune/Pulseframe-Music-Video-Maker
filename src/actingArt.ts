/** Pictures for the five acting profiles (public/presets/acting/<id>.webp), matched by exact profile id, never by position or label.
 *  Decoration only: small illustrative prototypes (about 290 px wide), never project media, never sent to a model, never a character reference.
 *  A profile without a picture is drawn with a neutral panel. A test checks this list against the files and against the engine's profiles. */
export const ACTING_ART: readonly string[] = ["natural", "restrained", "expressive", "dramatic", "energetic"];
/** how big the acting is, for the little meter on each card: a size, not a depth of feeling */
export const ACTING_LEVEL: Readonly<Record<string, number>> = { restrained: 1, natural: 2, expressive: 3, dramatic: 4, energetic: 5 };
const base = () => (import.meta.env?.BASE_URL ?? "/");
/** The picture of an acting profile, or null. Pure. */
export const actingArtUrl = (id: string): string | null => (ACTING_ART.includes(id) ? `${base()}presets/acting/${id}.webp` : null);
