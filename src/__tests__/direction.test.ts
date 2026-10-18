import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { MODES, readingLine } from "../Direction";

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
