import { describe, expect, it } from "vitest";
import { ALL_TRACKS, PRESETS, cleanTracks, densityOf, stack, toggleTrack } from "../timelineTracks";
import { readLayout, writeLayout } from "../timelineView";

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe("timeline track layout", () => {
  it("keeps the old tops when every track shows (6, 32, 90, 118), with the lanes and shots below the spoken rows", () => {
    const s = stack(ALL_TRACKS, 30, 60, 100);
    expect([s.sections, s.music, s.lyrics, s.spoken]).toEqual([6, 32, 90, 118]);
    expect(s.topH).toBe(118);
    expect(s.overlays).toBe(118 + 30);
    expect(s.shots).toBe(118 + 30 + 60);
    expect(s.transitions).toBe(118 + 30 + 60 + 100 + 6);
    expect(s.shotsH).toBe(s.transitions + 28);
  });
  it("closes the gap when a track is hidden, and never hides the shots", () => {
    const compact = stack(PRESETS.compact, 30, 60, 100);
    expect(compact.music).toBe(32);
    expect(compact.shots).toBe(6 + 26 + 58);               // sections and music, then the shots
    expect(compact.shotsH).toBe(compact.shots + 100 + 6);  // no transition row
    const bare = stack([], 0, 0, 80);
    expect(bare.shots).toBe(6);
  });
  it("names the three presets and calls anything else custom", () => {
    expect(densityOf(PRESETS.compact)).toBe("compact");
    expect(densityOf(PRESETS.standard)).toBe("standard");
    expect(densityOf(ALL_TRACKS)).toBe("professional");
    expect(densityOf(toggleTrack(ALL_TRACKS, "lyrics"))).toBe("custom");
  });
  it("toggles one track and keeps the timeline's own order", () => {
    expect(toggleTrack(["music", "sections"], "lyrics")).toEqual(["sections", "music", "lyrics"]);
    expect(toggleTrack(ALL_TRACKS, "overlays")).not.toContain("overlays");
  });
  it("drops unknown or repeated track ids from a damaged setting", () => {
    expect(cleanTracks(["music", "bogus", "music", 7, "lyrics"])).toEqual(["music", "lyrics"]);
    expect(cleanTracks("nope")).toBeUndefined();
  });
  it("remembers the tracks for one project and ignores a damaged or empty list", () => {
    const st = mem();
    writeLayout("/a", { tracks: ["sections", "music"] }, st);
    expect(readLayout("/a", st).tracks).toEqual(["sections", "music"]);
    expect(readLayout("/b", st).tracks).toBeUndefined();
    st.setItem("pf-tl:/c", JSON.stringify({ tracks: ["bogus"] }));
    expect(readLayout("/c", st).tracks).toBeUndefined();
    writeLayout("/a", { pps: 40 }, st);
    expect(readLayout("/a", st)).toMatchObject({ pps: 40, tracks: ["sections", "music"] });
  });
});
