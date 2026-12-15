/** Pictures for the Dance Studio (public/art/dance). Decoration only: never project media, never sent to a model.
 *  A tradition without a picture yet is drawn as a plain tile, so adding one is just dropping `<tradition id>.webp` in the folder and listing the id here. */
export const DANCE_ART: readonly string[] = [
  "afrobeats", "nigerian-traditional", "amapiano-sa", "hip-hop", "dancehall-caribbean", "latin", "south-asian", "jazz-contemporary", "k-pop",
];

/** Short names for the tradition cards; the full name stays as the card's tooltip and the filter list. */
export const SHORT: Record<string, [string, string]> = {
  "afrobeats": ["Afrobeats", "Nigeria and Ghana"],
  "nigerian-traditional": ["Nigerian", "Traditional and cultural"],
  "amapiano-sa": ["Amapiano", "South African street"],
  "west-africa-social": ["West African", "Social and coastal"],
  "central-africa": ["Central African", "Rumba, soukous, kizomba"],
  "east-africa": ["East African", "Kenya, Tanzania, Uganda"],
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

export const artUrl = (id: string): string | null => (DANCE_ART.includes(id) ? `/art/dance/${id}.webp` : null);
export const shortName = (id: string, full: string): [string, string] => SHORT[id] ?? [full, ""];
