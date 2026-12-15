/** Pictures for the five ways a scene can be played (public/scene-direction/<mode>.webp). Decoration only: never project media, never sent to a model, never a reference.
 *  A mode without a picture is drawn with its icon. The list says which have one; a test checks it against the files. */
export const MODE_ART: readonly string[] = [];
const base = () => (import.meta.env?.BASE_URL ?? "/");
/** The picture of a performance approach, or null. Pure. */
export const modeArtUrl = (mode: string): string | null => (MODE_ART.includes(mode) ? `${base()}scene-direction/${mode}.webp` : null);
