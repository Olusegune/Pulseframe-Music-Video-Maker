/** Pictures for the Direction Library (public/directions/<direction id>.webp). Decoration only: never project media, never sent to a model.
 *  The engine's library stays the one source of truth for which directions exist; this file only says which of them have a picture. A direction without one is drawn as its palette. */
export const DIRECTION_ART: readonly string[] = [];

const base = () => (import.meta.env?.BASE_URL ?? "/");
const has = (id: string) => DIRECTION_ART.includes(id);
/** The picture of a built-in direction, or null (your own directions never show one; they are drawn from their palette). Pure. */
export const directionArtUrl = (id: string, custom = false): string | null => (custom || !has(id) ? null : `${base()}directions/${id}.webp`);
