import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

import { changeLine, VersionsSheet } from "../Versions";
import { DirectorsReviewSheet, KIND_LABEL } from "../DirectorsReview";
import { Lanes, SoundLanesSheet } from "../SoundLanes";
import { Cell, CastBoardSheet } from "../CastBoard";
import type { CastCell, SoundLanes } from "../api";

describe("versions", () => {
  it("reads a change as a sentence", () => {
    expect(changeLine({ shot: "S01-01", what: "Take window", a: "-", b: '{"mode":"tail"}' })).toBe('S01-01: Take window, - → {"mode":"tail"}');
    expect(changeLine({ shot: null, what: "On-screen layers", a: "none", b: "changed" })).toContain("Project: On-screen layers");
  });
  it("opens as a sheet that says no media is copied or removed", () => {
    const html = renderToStaticMarkup(<VersionsSheet dir="/p" playhead={12.4} onClose={() => {}} onChanged={() => {}} />);
    expect(html).toContain("Versions");
    expect(html).toContain("no take or picture is ever copied, changed or removed");
    expect(html).toContain("Save this cut");
  });
});

describe("the director's review", () => {
  it("has plain words for every kind of finding", () => {
    for (const k of ["off_beat", "section_change", "climax_pace", "same_framing", "too_many_beats", "payoff_cut_away", "footage_left_out", "continuity"]) expect(KIND_LABEL[k], k).toBeTruthy();
  });
  it("opens as a sheet that says it is free and changes nothing until you accept", () => {
    const html = renderToStaticMarkup(<DirectorsReviewSheet dir="/p" onClose={() => {}} onSelectShot={() => {}} onOpenSuggestions={() => {}} />);
    expect(html).toContain("Director&#x27;s review");
    expect(html).toContain("Free and offline");
  });
});

const lanes = (over: Partial<SoundLanes> = {}): SoundLanes => ({ duration: 20, bpm: 120, wave: [0.1, 0.9, 0.5, 1], beats: [0, 0.5, 1], downbeats: [0], own_sound_shots: 1,
  sections: [{ start: 0, end: 10, label: "Verse", energy: 4 }, { start: 10, end: 20, label: "Chorus", energy: 7 }], words: [{ start: 1, end: 3, text: "hello" }],
  shots: [{ shot: "S01-01", start: 0, end: 5, take: true, own_sound: true, own_gain: null }, { shot: "S01-02", start: 5, end: 9, take: true, own_sound: false, own_gain: null }, { shot: "S01-03", start: 9, end: 12, take: true, own_sound: null, own_gain: null },
          { shot: "S01-04", start: 12, end: 20, take: false, own_sound: null, own_gain: null }],
  layers: [{ id: "o1", kind: "text", label: "Title", start: 1, end: 4, enabled: true }], ...over });

describe("sound lanes", () => {
  it("draws every lane and says what it holds to a screen reader", () => {
    const html = renderToStaticMarkup(<Lanes data={lanes()} time={5} />);
    expect(html).toContain("1 lines of words");
    expect(html).toContain("4 shots");
    expect(html.match(/sl-shot on/g)?.length).toBe(1);
    expect(html.match(/sl-shot off/g)?.length).toBe(1);
    expect(html.match(/sl-shot unk/g)?.length).toBe(2);
    expect(html).toContain("sl-head");
    expect(html).toContain("Verse");
  });
  it("says why a shot is the colour it is", () => {
    const html = renderToStaticMarkup(<Lanes data={lanes()} time={0} />);
    expect(html).toContain("S01-04: no take yet");
    expect(html).toContain("S01-03: sound not measured yet");
  });
  it("copes with an empty project", () => {
    expect(renderToStaticMarkup(<Lanes data={lanes({ wave: [], beats: [], downbeats: [], sections: [], words: [], shots: [], layers: [], duration: 0 })} time={0} />)).toContain("sl-head");
    expect(renderToStaticMarkup(<SoundLanesSheet dir="/p" time={0} onSeek={() => {}} onClose={() => {}} />)).toContain("Sound and words");
  });
});

describe("the cast board", () => {
  const cell = (over: Partial<CastCell> = {}): CastCell => ({ words: ["white", "undershirt"], shots: ["S01-01"], drift: [], changed: false, unknown: false, ...over });
  it("marks drift and change, and leaves a scene they are not in empty", () => {
    expect(renderToStaticMarkup(<table><tbody><tr><Cell cell={cell({ drift: [["S03-01", "S03-03"]] })} onShot={() => {}} /></tr></tbody></table>)).toContain("cb-cell drift");
    expect(renderToStaticMarkup(<table><tbody><tr><Cell cell={cell({ changed: true })} onShot={() => {}} /></tr></tbody></table>)).toContain("cb-cell change");
    expect(renderToStaticMarkup(<table><tbody><tr><Cell onShot={() => {}} /></tr></tbody></table>)).toContain("not in this scene");
    expect(renderToStaticMarkup(<table><tbody><tr><Cell cell={cell({ unknown: true, words: [] })} onShot={() => {}} /></tr></tbody></table>)).toContain("not described");
  });
  it("opens as a sheet that is honest about reading words only", () => {
    expect(renderToStaticMarkup(<CastBoardSheet dir="/p" onClose={() => {}} onSelectShot={() => {}} />)).toContain("It reads words only");
  });
});

import { TakeBar } from "../Board";
import type { BoardShot } from "../api";

describe("the take bar on a timeline card", () => {
  const shot = (over: Partial<BoardShot> = {}): BoardShot => ({ id: "S08-05", scene: 8, start: 143.8, end: 146.3, beat: "", performers: [], status: "ready", locked: false, approved: null, thumb_src: null, thumb_source: "placeholder",
    preview: "generations/x.mp4", keyframe: null, versions: [], references: [], take_seconds: 4.46, ...over });
  it("shows how much of the take is left out", () => {
    const html = renderToStaticMarkup(<TakeBar shot={shot()} />);
    expect(html).toContain("take-bar");
    expect(html).toContain("0.0–2.5 s of this 4.5 s take; 2.0 s is left out");
  });
  it("follows the take window", () => {
    const html = renderToStaticMarkup(<TakeBar shot={shot({ fit: { mode: "tail" } })} />);          // the end was chosen: the bright part moves to the end of the take
    expect(html).toContain("2.0–4.5 s of this 4.5 s take");
    expect(html).toContain("left:43.9");
  });
  it("says when the take is too short and its last picture is held", () => {
    expect(renderToStaticMarkup(<TakeBar shot={shot({ take_seconds: 1.2 })} />)).toContain("held for 1.3 s");
  });
  it("stays out of the way when the take fits, or there is no take", () => {
    expect(renderToStaticMarkup(<TakeBar shot={shot({ take_seconds: 2.7 })} />)).toBe("");
    expect(renderToStaticMarkup(<TakeBar shot={shot({ take_seconds: null })} />)).toBe("");
    expect(renderToStaticMarkup(<TakeBar shot={shot({ take_seconds: undefined })} />)).toBe("");
  });
});
