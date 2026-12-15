/** Pictures for the Dance Studio (public/dance-studio). Decoration only: never project media, never sent to a model, never a pose or motion reference.
 *  The tradition pictures stand for a whole tradition, not for any one move. The library in the engine stays the one source of truth for which traditions and moves exist;
 *  this file only says which of them have a picture. A tradition without one is drawn as a plain tile. */
export const DANCE_ART: readonly string[] = [
  "afrobeats", "amapiano-sa", "central-africa", "dancehall-caribbean", "east-africa", "hip-hop", "house-club", "jazz-contemporary",
  "k-pop", "latin", "middle-east", "neo-soul", "nigerian-traditional", "south-asian", "swing-funk-disco", "west-africa-social",
];

/** Moves that have a picture of their own (public/dance-studio/moves/<move id>.webp), and what kind it is. Both kinds are draft illustrations that no dancer has checked:
 *  "concept" is a generated bronze figure, "pose" a simplified mannequin pose study. Neither is a movement reference, and neither is ever sent to a model.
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
  "swange": "pose",
  "dundun-sway": "pose",
  "sato-march": "pose",
  "gwara-gwara": "pose",
  "pantsula-spin": "pose",
  "vosho": "pose",
  "gqom-stomp": "pose",
  "log-drum-sway": "pose",
  "gumboot": "pose",
  "isicathamiya-step": "pose",
  "sabar-step": "pose",
  "coupe-decale": "pose",
  "kpanlogo": "pose",
  "mbalax-bounce": "pose",
  "highlife-step": "pose",
  "ndombolo": "pose",
  "soukous-footwork": "pose",
  "kuduro": "pose",
  "kizomba-basic": "pose",
  "semba-step": "pose",
  "rumba-congolaise": "pose",
  "chakacha": "pose",
  "neo-head-nod": "pose",
  "neo-shoulder-sway": "pose",
  "neo-step-touch": "pose",
  "neo-hip-roll": "pose",
  "neo-wave": "pose",
  "neo-snap-sway": "pose",
  "neo-mic-reach": "pose",
  "neo-soul-train-strut": "pose",
  "neo-lean-back": "pose",
  "neo-breath-lift": "pose",
  "neo-figure-eight": "pose",
  "neo-two-step": "pose",
  "hh-two-step": "pose",
  "running-man": "pose",
  "body-wave-hh": "pose",
  "top-rock": "pose",
  "six-step": "pose",
  "dougie": "pose",
  "chest-pop": "pose",
  "cabbage-patch": "pose",
  "wining": "pose",
  "dutty-wine": "pose",
  "bogle": "pose",
  "soca-jump": "pose",
  "whine-and-dip": "pose",
  "dancehall-pose": "pose",
  "tabanca-sway": "pose",
  "salsa-basic": "pose",
  "bachata-basic": "pose",
  "cumbia-step": "pose",
  "merengue-march": "pose",
  "reggaeton-dembow": "pose",
  "cha-cha-lock": "pose",
  "salsa-spin": "pose",
  "bhangra-shoulder": "pose",
  "bhangra-dumhal": "pose",
  "garba-circle": "pose",
  "kathak-chakkar": "pose",
  "bollywood-hook": "pose",
  "bhangra-shoulder-shake": "pose",
  "lavani-sway": "pose",
  "kpop-point": "pose",
  "kpop-formation": "pose",
  "kpop-heart": "pose",
  "kpop-slow-roll": "pose",
  "kpop-power-stomp": "pose",
  "jazz-walk": "pose",
  "pas-de-bourree": "pose",
  "contemp-floor-reach": "pose",
  "fouette-turn": "pose",
  "leap-split": "pose",
  "lyrical-arc": "pose",
  "charleston": "pose",
  "disco-point": "pose",
  "funk-bounce": "pose",
  "twist": "pose",
  "soul-slide": "pose",
  "swing-out": "pose",
  "jacking": "pose",
  "shuffle": "pose",
  "hands-up-pulse": "pose",
  "lofting": "pose",
  "shimmy": "pose",
  "hip-drop": "pose",
  "dabke-line": "pose",
  "raqs-sway": "pose"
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
