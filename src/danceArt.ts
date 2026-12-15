/** Pictures for the Dance Studio (public/dance-studio). Decoration only: never project media, never sent to a model, never a pose or motion reference.
 *  The tradition pictures stand for a whole tradition, not for any one move. The library in the engine stays the one source of truth for which traditions and moves exist;
 *  this file only says which of them have a picture. A tradition without one is drawn as a plain tile. */
export const DANCE_ART: readonly string[] = [
  "afrobeats", "amapiano-sa", "central-africa", "dancehall-caribbean", "east-africa", "hip-hop", "house-club", "jazz-contemporary",
  "k-pop", "latin", "middle-east", "neo-soul", "nigerian-traditional", "south-asian", "swing-funk-disco", "west-africa-social",
];

/** Moves that have an illustration of their own (public/dance-studio/moves/<move id>.webp). None yet. List an id here only when a picture made for that move exists. */
export const MOVE_ART: readonly string[] = [];

/** Short names for the tradition cards; the full name stays as the card's tooltip and the filter list. A tradition not listed keeps its full name. */
export const SHORT: Record<string, [string, string]> = {
  "afrobeats": ["Afrobeats", "Nigeria and Ghana"],
  "nigerian-traditional": ["Nigerian", "Traditional and cultural"],
  "amapiano-sa": ["Amapiano", "South African street"],
  "west-africa-social": ["West African", "Social and coastal"],
  "central-africa": ["Central African", "Rumba, soukous, kizomba"],
  "east-africa": ["East African", "Social and festival"],
  "neo-soul": ["Neo-soul", "and R&B"],
  "hip-hop": ["Hip-hop", "and street"],
  "dancehall-caribbean": ["Dancehall", "Soca and Caribbean"],
  "latin": ["Latin", "Social and reggaeton"],
  "south-asian": ["South Asian", "Bhangra, garba, Bollywood"],
  "k-pop": ["K-pop", "Idol choreography"],
  "jazz-contemporary": ["Jazz", "Contemporary and ballet"],
  "swing-funk-disco": ["Swing and funk", "Soul and disco"],
  "house-club": ["House and club", "Club floor"],
  "middle-east": ["Middle Eastern", "and North African"],
};

const base = (): string => ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/").replace(/\/?$/, "/");

export const artUrl = (id: string): string | null => (DANCE_ART.includes(id) ? `${base()}dance-studio/traditions/${id}.webp` : null);
/** A picture made for this one move, or null. A move you added or corrected never shows a built-in picture. */
export const moveArtUrl = (id: string, custom = false): string | null => (!custom && MOVE_ART.includes(id) ? `${base()}dance-studio/moves/${id}.webp` : null);
export const shortName = (id: string, full: string): [string, string] => SHORT[id] ?? [full, ""];
