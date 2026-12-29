import { t as tr } from "./i18n";
/** Which tracks the timeline shows, and where each sits. The tracks are what the timeline already has; hiding one hides only its row (nothing is deleted or stopped),
 *  and the shots are always shown. Three presets name the usual sets; anything else is "custom". Pure, so the layout can be tested without a screen. */
export const TRACKS = [
  ["sections", tr("Song sections")],
  ["music", "Music"],
  ["lyrics", "Lyrics"],
  ["spoken", tr("Spoken lines")],
  ["overlays", tr("Overlays (text, pictures, shapes)")],
  ["transitions", "Transitions"],
] as const;
export type TrackId = (typeof TRACKS)[number][0];
export const ALL_TRACKS: readonly TrackId[] = TRACKS.map((t) => t[0]);
export type Density = "compact" | "standard" | "professional" | "custom";
export const PRESETS: Record<Exclude<Density, "custom">, readonly TrackId[]> = {
  compact: ["sections", "music"],
  standard: ["sections", "music", "lyrics", "spoken", "transitions"],
  professional: ALL_TRACKS,
};
export const DENSITY_NOTE: Record<Exclude<Density, "custom">, string> = {
  compact: tr("Song sections, music and shots"),
  standard: tr("Adds lyrics, spoken lines and transitions"),
  professional: tr("Every track, including overlays"),
};

/** Only known track ids, once each, in the timeline's own order. Anything else is dropped. */
export function cleanTracks(v: unknown): TrackId[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const set = new Set(v.filter((x): x is TrackId => (ALL_TRACKS as readonly unknown[]).includes(x)));
  return ALL_TRACKS.filter((t) => set.has(t));
}
/** The named preset these tracks make, or "custom". */
export function densityOf(tracks: readonly TrackId[]): Density {
  const s = new Set(tracks);
  for (const [name, list] of Object.entries(PRESETS) as [Exclude<Density, "custom">, readonly TrackId[]][]) if (list.length === s.size && list.every((t) => s.has(t))) return name;
  return "custom";
}
export const toggleTrack = (tracks: readonly TrackId[], id: TrackId): TrackId[] => ALL_TRACKS.filter((t) => (t === id ? !tracks.includes(t) : tracks.includes(t)));

export const SECTIONS_BLOCK = 26, MUSIC_BLOCK = 58, LYRICS_BLOCK = 28, TRANSITIONS_BLOCK = 28;
export type Stack = { sections: number; music: number; lyrics: number; spoken: number; overlays: number; shots: number; transitions: number; topH: number; shotsH: number };
/** The top of each visible row, stacked from the top of the timeline. With every track shown the tops are the ones the timeline always had (6, 32, 90, 118). `spokenH` and `lanesH` are the heights those rows need. */
export function stack(show: readonly TrackId[], spokenH: number, lanesH: number, cardH: number): Stack {
  const on = new Set(show);
  let y = 6;
  const out = { sections: y, music: 0, lyrics: 0, spoken: 0, overlays: 0, shots: 0, transitions: 0, topH: 0, shotsH: 0 };
  if (on.has("sections")) { out.sections = y; y += SECTIONS_BLOCK; } else y = 6;
  if (on.has("music")) { out.music = y; y += MUSIC_BLOCK; }
  if (on.has("lyrics")) { out.lyrics = y; y += LYRICS_BLOCK; }
  out.topH = y; out.spoken = y;
  if (on.has("spoken")) y += spokenH;
  if (on.has("overlays")) { out.overlays = y; y += lanesH; }
  out.shots = y; y += cardH + 6;
  out.transitions = y;
  if (on.has("transitions")) y += TRANSITIONS_BLOCK;
  out.shotsH = y;
  return out;
}
