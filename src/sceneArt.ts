/** Pictures for the five ways a scene can be played (public/scene-direction/<mode>.webp). Decoration only: never project media, never sent to a model, never a reference.
 *  The pictures are small illustrative prototypes (163 to 400 px wide), shown cropped; they are labelled illustrative wherever they stand in for a scene. A mode without a picture is drawn with its icon. The list says which have one; a test checks it against the files. */
export const MODE_ART: readonly string[] = ["naturalistic", "restrained", "expressive", "symbolic", "full"];
const base = () => (import.meta.env?.BASE_URL ?? "/");
/** The picture of a performance approach, or null. Pure. */
export const modeArtUrl = (mode: string): string | null => (MODE_ART.includes(mode) ? `${base()}scene-direction/${mode}.webp` : null);
