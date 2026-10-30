import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(() => Promise.resolve(null)), convertFileSrc: (p: string) => p }));

import { PD_TABS, PRESET_HINTS, PerformanceDirectorSheet, clock, isContradiction, momentLine, priceLine, sourceLabel, stateLine, stripGeometry, toLines, wordsOf } from "../PerformanceDirector";
import { railLayout, TOOL_ORDER } from "../railTools";
import { keyframeLookChanged, keyframeMadeIn } from "../styleStale";
import { clampText, performerNames, performerNotes } from "../ShotSummary";

describe("how the Performance Director writes things down", () => {
  it("writes a time in the song as m:ss", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(32)).toBe("0:32");
    expect(clock(84.9)).toBe("1:24");
    expect(clock(-3)).toBe("0:00");
  });
  it("never lets a guess pass for a decision", () => {
    expect(sourceLabel("you")).toEqual({ text: "yours", weak: false });
    expect(sourceLabel("ai").weak).toBe(false);
    expect(sourceLabel("keywords")).toEqual({ text: "word guess, weak", weak: true });
  });
  it("says what an AI step costs before it does anything", () => {
    expect(priceLine({ calls: 1, usd: 0, local: true, note: "" })).toBe("free (your local model)");
    expect(priceLine({ calls: 1, usd: 0.004, local: false, note: "" })).toBe("about $0.01");
    expect(priceLine({ calls: 1, usd: 0.1234, local: false, note: "" })).toBe("about $0.12");
  });
  it("sees when a person is played both ways", () => {
    expect(isContradiction({ inner: "terrified", outer: "confident" })).toBe(true);
    expect(isContradiction({ inner: "calm", outer: " Calm " })).toBe(false);
    expect(isContradiction({ inner: "terrified", outer: "" })).toBe(false);
  });
  it("keeps a list as one item per line", () => {
    expect(toLines("a\n\n  b  \n")).toEqual(["a", "b"]);
    expect(toLines("")).toEqual([]);
  });
  it("shows the words a moment covers, shortened", () => {
    const all = [{ index: 0, text: "My mind dey pack bag" }, { index: 1, text: "Before trouble land" }];
    expect(wordsOf([0, 1], all)).toBe("My mind dey pack bag / Before trouble land");
    expect(wordsOf([5], all)).toBe("");
    expect(wordsOf([0], [{ index: 0, text: "x".repeat(200) }]).length).toBe(88);
  });
});

describe("the sheet", () => {
  const html = renderToStaticMarkup(<PerformanceDirectorSheet dir="d" onClose={() => {}} />);
  it("is a dialog with a labelled tab list, and only the open tab can be tabbed to", () => {
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-label="Performance Director sections"');
    for (const t of PD_TABS) expect(html).toContain(`id="pd-tab-${t.id}"`);
    expect(html.match(/role="tab"/g)?.length).toBe(PD_TABS.length);
    expect(html.match(/tabindex="0"/g)?.length).toBeGreaterThanOrEqual(1);
    expect(html.match(/aria-selected="true"/g)?.length).toBe(1);
    expect(html).toContain('aria-controls="pd-panel-emotion"');
  });
  it("promises that nothing is spent without a price", () => {
    expect(html).toContain("nothing is sent or spent without showing the price first");
  });
  it("is one press away under More (the rail keeps to five tools a step), and needs a shot plan", () => {
    expect(TOOL_ORDER).toContain("performance");
    expect(railLayout({ hasPlan: true, phase: "keyframes" }).more).toContain("performance");
    expect(railLayout({ hasPlan: true, phase: "keyframes", promote: "performance" }).shown).toContain("performance");
    expect(railLayout({ hasPlan: false, phase: "plan" }).shown).not.toContain("performance");
    expect(railLayout({ hasPlan: false, phase: "plan" }).more).not.toContain("performance");
  });
});

import { beatAt, cardAt, draftPrice, lyricAt, nextUp, playBlocker, type RhCard } from "../Rehearsal";

const card = (over: Partial<RhCard> = {}): RhCard => ({ shot: "S01", scene: 1, start: 10, end: 20, image: null, people: ["Tunde"], caption: "c", directed: true, mode: "Acting", beats: [{ t: 1, text: "glances at the door" }, { t: 5, text: "looks back" }], ...over });

describe("the rehearsal clock", () => {
  it("shows the card whose shot is on at that moment, and nothing in a gap", () => {
    const cards = [card(), card({ shot: "S02", start: 20, end: 25 })];
    expect(cardAt(cards, 10)?.shot).toBe("S01");
    expect(cardAt(cards, 19.99)?.shot).toBe("S01");
    expect(cardAt(cards, 20)?.shot).toBe("S02");                  // a shot ends where the next begins
    expect(cardAt(cards, 25)).toBeNull();
    expect(cardAt(cards, 5)).toBeNull();
  });
  it("shows the words as they are sung, held a moment at least", () => {
    const lines = [{ start: 4, end: 4.1, text: "My mind dey pack bag" }, { start: 8, end: 10, text: "Before trouble land" }];
    expect(lyricAt(lines, 4.3)).toBe("My mind dey pack bag");
    expect(lyricAt(lines, 5)).toBe("");
    expect(lyricAt(lines, 9)).toBe("Before trouble land");
  });
  it("shows the acting beat in force, and none before the first has started", () => {
    expect(beatAt(card(), 10.5)).toBe("");
    expect(beatAt(card(), 11)).toBe("glances at the door");
    expect(beatAt(card(), 16)).toBe("looks back");
    expect(beatAt(null, 12)).toBe("");
  });
  it("writes a draft price in dollars", () => {
    expect(draftPrice(0.3)).toBe("about $0.30");
    expect(draftPrice(12.5)).toBe("about $12.50");
  });
});

describe("the Rehearsal tab", () => {
  it("is in the sheet, between the beats and the shots", () => {
    const ids = PD_TABS.map((t) => t.id);
    expect(ids.indexOf("rehearsal")).toBe(ids.indexOf("beats") + 1);
    expect(ids.indexOf("rehearsal")).toBeLessThan(ids.indexOf("shots"));
  });
});

describe("following a person's feeling across shots", () => {
  it("says what they feel, what they show and how big they play it", () => {
    expect(stateLine({ felt: "dread", shown: "ease", size: 3, turning_point: false })).toBe("feels dread, shows ease, played at 3/10");
    expect(stateLine({ felt: "", shown: "", size: 0, turning_point: true })).toBe("played at 0/10 · a turning point");
    expect(stateLine({ felt: "", shown: "", size: null, turning_point: false })).toBe("nothing known yet");
  });
});

describe("the emotion strip", () => {
  const rows = [{ id: "a", start: 0, end: 30, intensity: 6, tension: 7, turning_point: false }, { id: "b", start: 80, end: 100, intensity: 10, tension: 0, turning_point: true },
    { id: "c", start: 119.9, end: 120, intensity: -4, tension: 99, turning_point: false }];
  it("places each moment by its time in the song", () => {
    const g = stripGeometry(rows, 120);
    expect(g[0]).toMatchObject({ left: 0, width: 25 });
    expect(g[1].left).toBeCloseTo(66.67, 1);
    expect(g[1].width).toBeCloseTo(16.67, 1);
    expect(g[1].turning).toBe(true);
  });
  it("makes a stronger feeling taller and a tenser one redder, and keeps every bar visible and inside", () => {
    const g = stripGeometry(rows, 120);
    expect(g[1].height).toBeGreaterThan(g[0].height);
    expect(g[0].tension).toBeCloseTo(0.7);
    expect(g[2].height).toBe(12);                                  // an impossible feeling is clamped, not drawn below the floor
    expect(g[2].tension).toBe(1);
    expect(g[2].width).toBeGreaterThanOrEqual(0.6);                // a very short moment can still be pressed
    expect(g.every((b) => b.left >= 0 && b.left <= 100 && b.height <= 100)).toBe(true);
  });
  it("copes with a song of no length", () => {
    expect(stripGeometry(rows.slice(0, 1), 0)[0].left).toBe(0);
  });
  it("writes a moment in one line", () => {
    expect(momentLine({ felt: "dread", shown: "ease" })).toBe("dread → ease");
    expect(momentLine({ felt: "dread", shown: "" })).toBe("dread");
    expect(momentLine({ felt: "", shown: "" })).toBe("nothing written yet");
  });
});

describe("what the screen tells you when something cannot be done yet", () => {
  it("says when the next shot starts, in a gap", () => {
    const cards = [card({ start: 10, end: 20 }), card({ shot: "S02", start: 30, end: 40 })];
    expect(nextUp(cards, 3)).toBe("Between shots · S01 in 7 s");
    expect(nextUp(cards, 25)).toBe("Between shots · S02 in 5 s");
    expect(nextUp(cards, 45)).toBe("No more shots");
    expect(nextUp(cards, 9.9)).toBe("Between shots · S01 in 1 s");
  });
  it("says why Play is not available", () => {
    expect(playBlocker(null, 3)).toBe("This project has no song file to play.");
    expect(playBlocker("/p/song.wav", 0)).toBe("There are no shots in this part of the song.");
    expect(playBlocker("/p/song.wav", 3)).toBe("");
  });
  it("describes every creative control", () => {
    const ids = ["more_restrained", "more_vulnerable", "more_tension", "less_exaggerated", "longer_hesitation", "reduce_body_movement", "stronger_eye_contact", "less_dancing", "more_intimate_framing", "more_expressive"];
    for (const id of ids) expect(PRESET_HINTS[id]?.length, id).toBeGreaterThan(10);
    expect(Object.keys(PRESET_HINTS).sort()).toEqual([...ids].sort());
  });
});

describe("a shot's look and its keyframe", () => {
  const jobs = [{ kind: "image", state: "ready", output: "media/a.png", look: "live-action" }, { kind: "image", state: "ready", output: "media/b.png", look: "low-poly" },
    { kind: "video", state: "ready", output: "v.mp4", look: "claymation" }, { kind: "image", state: "failed", output: "media/c.png", look: "anime" }];
  it("finds the look the approved keyframe was made in", () => {
    expect(keyframeMadeIn(jobs, "project:media/a.png")).toBe("live-action");
    expect(keyframeMadeIn(jobs, "project:media/b.png")).toBe("low-poly");
  });
  it("says nothing when it cannot know", () => {
    expect(keyframeMadeIn(jobs, null)).toBeNull();
    expect(keyframeMadeIn(jobs, "project:media/mine.png")).toBeNull();               // the person's own picture
    expect(keyframeMadeIn(jobs, "project:media/c.png")).toBeNull();                  // not a finished job
    expect(keyframeMadeIn([{ kind: "image", state: "ready", output: "media/a.png" }], "project:media/a.png")).toBeNull();      // made before looks were recorded
  });
  it("asks for a new keyframe only when the look really differs", () => {
    expect(keyframeLookChanged("live-action", "low-poly")).toBe(true);
    expect(keyframeLookChanged("low-poly", "low-poly")).toBe(false);
    expect(keyframeLookChanged(null, "low-poly")).toBe(false);
  });
});

describe("the Shot tab's summary", () => {
  const two = ["Sege (Black Nigerian, 30s, wearing a faded velvet blazer, eyes showing emotional weariness)", "Amara (Black Nigerian, 30s, wearing a silk blouse with intricate patterns)"];
  it("shows names, not their whole descriptions", () => {
    expect(performerNames(two)).toEqual(["Sege", "Amara"]);
    expect(performerNames(["Tunde", "  ", "Dr Adeyemi (the doctor)"])).toEqual(["Tunde", "Dr Adeyemi"]);
    expect(performerNames([])).toEqual([]);
  });
  it("keeps the descriptions for the fold that opens them", () => {
    expect(performerNotes(two)[0]).toEqual({ name: "Sege", note: "Black Nigerian, 30s, wearing a faded velvet blazer, eyes showing emotional weariness" });
    expect(performerNotes(["Tunde"])).toEqual([{ name: "Tunde", note: "" }]);
  });
  it("cuts a long text at the end of a sentence, and says when it did", () => {
    const text = "Amara and Sege laugh together over dinner. She leans against him. He smiles. For a moment, he seems completely at ease. Then she wraps her arms around him. His eyes drift toward the hallway.";
    const c = clampText(text, 100);
    expect(c.cut).toBe(true);
    expect(c.short.endsWith(".")).toBe(true);
    expect(c.short.length).toBeLessThanOrEqual(100);
    expect(text.startsWith(c.short)).toBe(true);
  });
  it("leaves a short text alone and cuts a long one with no full stop at a word", () => {
    expect(clampText("A short line.", 100)).toEqual({ short: "A short line.", cut: false });
    const w = clampText("word ".repeat(80), 50);
    expect(w.cut).toBe(true);
    expect(w.short.endsWith("…")).toBe(true);
    expect(w.short.length).toBeLessThanOrEqual(52);
  });
});
