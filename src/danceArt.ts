/** Pictures for the Dance Studio (public/dance-studio). Decoration only: never project media, never sent to a model, never a pose or motion reference.
 *  The tradition pictures stand for a whole tradition, not for any one move. The library in the engine stays the one source of truth for which traditions and moves exist;
 *  this file only says which of them have a picture. A tradition without one is drawn as a plain tile. */
export const DANCE_ART: readonly string[] = [
  "afrobeats", "amapiano-sa", "central-africa", "dancehall-caribbean", "east-africa", "hip-hop", "house-club", "jazz-contemporary",
  "k-pop", "latin", "middle-east", "neo-soul", "nigerian-traditional", "south-asian", "swing-funk-disco", "west-africa-social",
];

/** Moves that have a picture of their own (public/dance-studio/moves/<move id>.webp), and what kind it is. Both kinds are draft illustrations that no dancer has checked:
 *  "concept" is a generated bronze figure (every move has one now), "pose" a simplified mannequin pose study (none left, kept for a future move that only has one). Neither is a movement reference, and neither is ever sent to a model.
 *  The four ceremonial moves have none. A move you added or corrected never shows one (see moveArtUrl). Add an id here only with its file, with the same id as the library. */
export const MOVE_ART: Readonly<Record<string, "concept" | "pose">> = {
  "shaku-shaku": "concept",
  "zanku": "concept",
  "azonto": "concept",
  "shoki": "concept",
  "alkayida": "concept",
  "skelewu": "concept",
  "buga-pose": "concept",
  "legwork-bounce": "concept",
  "catwalk-step": "concept",
  "gele-fling": "concept",
  "atilogwu": "concept",
  "ekombi": "concept",
  "swange": "concept",
  "dundun-sway": "concept",
  "sato-march": "concept",
  "gwara-gwara": "concept",
  "pantsula-spin": "concept",
  "vosho": "concept",
  "gqom-stomp": "concept",
  "log-drum-sway": "concept",
  "gumboot": "concept",
  "isicathamiya-step": "concept",
  "sabar-step": "concept",
  "coupe-decale": "concept",
  "kpanlogo": "concept",
  "mbalax-bounce": "concept",
  "highlife-step": "concept",
  "ndombolo": "concept",
  "soukous-footwork": "concept",
  "kuduro": "concept",
  "kizomba-basic": "concept",
  "semba-step": "concept",
  "rumba-congolaise": "concept",
  "chakacha": "concept",
  "neo-head-nod": "concept",
  "neo-shoulder-sway": "concept",
  "neo-step-touch": "concept",
  "neo-hip-roll": "concept",
  "neo-wave": "concept",
  "neo-snap-sway": "concept",
  "neo-mic-reach": "concept",
  "neo-soul-train-strut": "concept",
  "neo-lean-back": "concept",
  "neo-breath-lift": "concept",
  "neo-figure-eight": "concept",
  "neo-two-step": "concept",
  "hh-two-step": "concept",
  "running-man": "concept",
  "body-wave-hh": "concept",
  "top-rock": "concept",
  "six-step": "concept",
  "dougie": "concept",
  "chest-pop": "concept",
  "cabbage-patch": "concept",
  "wining": "concept",
  "dutty-wine": "concept",
  "bogle": "concept",
  "soca-jump": "concept",
  "whine-and-dip": "concept",
  "dancehall-pose": "concept",
  "tabanca-sway": "concept",
  "salsa-basic": "concept",
  "bachata-basic": "concept",
  "cumbia-step": "concept",
  "merengue-march": "concept",
  "reggaeton-dembow": "concept",
  "cha-cha-lock": "concept",
  "salsa-spin": "concept",
  "bhangra-shoulder": "concept",
  "bhangra-dumhal": "concept",
  "garba-circle": "concept",
  "kathak-chakkar": "concept",
  "bollywood-hook": "concept",
  "bhangra-shoulder-shake": "concept",
  "lavani-sway": "concept",
  "kpop-point": "concept",
  "kpop-formation": "concept",
  "kpop-heart": "concept",
  "kpop-slow-roll": "concept",
  "kpop-power-stomp": "concept",
  "jazz-walk": "concept",
  "pas-de-bourree": "concept",
  "contemp-floor-reach": "concept",
  "fouette-turn": "concept",
  "leap-split": "concept",
  "lyrical-arc": "concept",
  "charleston": "concept",
  "disco-point": "concept",
  "funk-bounce": "concept",
  "twist": "concept",
  "soul-slide": "concept",
  "swing-out": "concept",
  "jacking": "concept",
  "shuffle": "concept",
  "hands-up-pulse": "concept",
  "lofting": "concept",
  "shimmy": "concept",
  "hip-drop": "concept",
  "dabke-line": "concept",
  "raqs-sway": "concept"
};

/** Moves with a short silent looping motion study (public/dance-studio/previews/<move id>.gif): an approximate illustration of the motion, not a routine, not timed to any song. */
export const PREVIEWS: readonly string[] = ["shaku-shaku", "neo-shoulder-sway", "disco-point"];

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

const hasArt = (id: string): boolean => Object.prototype.hasOwnProperty.call(MOVE_ART, id);
const base = (): string => ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/").replace(/\/?$/, "/");

export const artUrl = (id: string): string | null => (DANCE_ART.includes(id) ? `${base()}dance-studio/traditions/${id}.webp` : null);
/** A picture made for this one move, or null. A move you added or corrected never shows a built-in picture. */
export const moveArtUrl = (id: string, custom = false): string | null => (!custom && hasArt(id) ? `${base()}dance-studio/moves/${id}.webp` : null);
/** The small label on a move's picture. Pure. */
export const artLabel = (id: string, custom = false): string | null => (custom || !hasArt(id) ? null : MOVE_ART[id] === "concept" ? "Illustrative" : "Pose study");
export const previewUrl = (id: string, custom = false): string | null => (!custom && PREVIEWS.includes(id) ? `${base()}dance-studio/previews/${id}.gif` : null);
export const shortName = (id: string, full: string): [string, string] => SHORT[id] ?? [full, ""];
