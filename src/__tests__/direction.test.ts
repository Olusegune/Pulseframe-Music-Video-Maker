import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { MODES, readingLine, clock, spanText, filterScenes, songLine } from "../Direction";
import { modeArtUrl, MODE_ART } from "../sceneArt";

describe("scene direction wording", () => {
  it("names the feeling and the numbers", () => {
    expect(readingLine({ dominant: "tenderness", secondary: "tension", tension: 6, vulnerability: 8 })).toBe("Tenderness and tension · tension 6 of 10 · vulnerability 8 of 10");
    expect(readingLine({ dominant: "", secondary: "", tension: 0, vulnerability: 0 })).toContain("No strong feeling found");
  });
  it("offers the five ways a scene can be played", () => {
    expect(MODES.map((m) => m[0])).toEqual(["naturalistic", "restrained", "expressive", "symbolic", "full"]);
  });
});

import { span } from "../Instruments";
import { impactLine } from "../StyleBible";

describe("instruments and art style wording", () => {
  it("says when an instrument plays", () => {
    expect(span({})).toBe("the whole song");
    expect(span({ from: 12, to: 60 })).toBe("12 s to 60 s");
    expect(span({ from: 30 })).toBe("30 s to the end");
  });
  it("says what changing the look leaves behind", () => {
    expect(impactLine({ keyframes: 0, takes: 0 }, "Anime")).toContain("Nothing has been made");
    expect(impactLine({ keyframes: 3, takes: 1 }, "Anime")).toContain("3 keyframes and 1 take were made");
  });
});

import { planLine, usd } from "../Advisor";

describe("model plan wording", () => {
  it("never shows a missing price as zero", () => {
    expect(usd(null)).toBe("no price known");
    expect(usd(2.5)).toBe("$2.50");
  });
  it("splits a plan's total", () => {
    expect(planLine({ video_usd: 2.35, keyframe_usd: 0.02, retries_usd: 0.59, reused: 19 })).toBe("$2.35 videos · $0.02 keyframes · $0.59 for remakes (assumed) · 19 finished shots reused");
  });
});

describe("scene direction screen helpers", () => {
  it("writes times and spans", () => { expect(clock(75.4)).toBe("1:15"); expect(spanText(0, 12)).toBe("0:00 – 0:12 · 12.0 s"); });
  it("filters scenes by words and by approach", () => {
    const l = [{ heading: "LIGHT", mode: "full" }, { heading: "STRETCH", mode: "restrained" }];
    expect(filterScenes(l, "str", "")).toHaveLength(1);
    expect(filterScenes(l, "", "full")[0].heading).toBe("LIGHT");
    expect(filterScenes(l, " ", "")).toHaveLength(2);
  });
  it("leaves out the parts of the song line it does not know", () => {
    expect(songLine({ bpm: 92, moods: ["tender", "dreamlike"] }, "Verse 1")).toBe("Song: 92 BPM  ·  Section: Verse 1  ·  Mood: Tender, Dreamlike");
    expect(songLine(undefined, undefined)).toBe("");
  });
  it("has a picture for each of the five approaches, by exact id, and none for anything else", () => {
    expect([...MODE_ART]).toEqual(MODES.map((m) => m[0]));
    for (const m of MODE_ART) expect(modeArtUrl(m)).toContain(`scene-direction/${m}.webp`);
    expect(modeArtUrl("Full choreography")).toBeNull();
  });
  it("lists exactly the pictures that are bundled", () => {
    const files = Object.keys(import.meta.glob("/public/scene-direction/*.webp")).map((f) => f.split("/").pop()!.replace(".webp", "")).sort();
    expect(files).toEqual([...MODE_ART].sort());
  });
});
