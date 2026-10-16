import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import exportSource from "../../analysis/pulseframe_analysis/export.py?raw";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

import { CUSTOM_MAX, CUSTOM_MIN, EXPORT_PRESETS, parseSize, presetForAspect } from "../exportPresets";
import { choiceFor, describeUse, gentleShots, needsAttention, planFit, speedToFit } from "../takeWindowMath";
import { TakeWindowPanel } from "../TakeWindow";
import type { FitRow } from "../api";

const row = (over: Partial<FitRow> = {}): FitRow => ({
  shot: "S08-05", scene: "A", start: 143.8, end: 146.3, slot_s: 2.5, approved: true, locked: false, fit: null, leftover_s: 1.96, flags: ["unused"],
  take: { id: "t1", output: "generations/x.mp4", kind: "video", seconds: 4.46 }, plan: { mode: "head", in_s: 0, speed: 1, used_s: 2.5, unused_s: 1.96, frozen_s: 0 }, ...over });

describe("export formats", () => {
  it("lists exactly the sizes the engine makes", () => {
    for (const p of EXPORT_PRESETS) {
      const line = new RegExp(String.raw`"${p.id}":\s*\{[^}]*"w":\s*${p.w},\s*"h":\s*${p.h}`);
      expect(exportSource, p.id).toMatch(line);
    }
  });
  it("has a format for every project shape the app offers, and the engine agrees on which", () => {
    for (const [aspect, id] of [["2.39:1", "cinema"], ["21:9", "ultrawide"], ["16:9", "youtube"], ["4:3", "classic"], ["1:1", "square"], ["4:5", "portrait"], ["9:16", "vertical"]]) {
      expect(presetForAspect(aspect), aspect).toBe(id);
      expect(EXPORT_PRESETS.some((p) => p.id === id)).toBe(true);
    }
    expect(exportSource).toContain('"21:9": "ultrawide"');
    expect(presetForAspect(undefined)).toBe("youtube");
    expect(presetForAspect("weird")).toBe("youtube");
  });
  it("keeps 21:9 apart from 2.39:1 (they are different shapes)", () => {
    expect(EXPORT_PRESETS.find((p) => p.id === "ultrawide")!.ar).toBeCloseTo(2.37, 1);
    expect(EXPORT_PRESETS.find((p) => p.id === "cinema")!.ar).toBeCloseTo(2.39, 1);
  });
  it("every size has even sides, which the video format needs", () => {
    for (const p of EXPORT_PRESETS) { expect(p.w % 2).toBe(0); expect(p.h % 2).toBe(0); }
  });
  it("reads a custom size like the engine does", () => {
    expect(parseSize("1920x1080")).toEqual({ w: 1920, h: 1080 });
    expect(parseSize(" 2561 X 1081 ")).toEqual({ w: 2560, h: 1080 });
    expect(parseSize("100x100")).toBeNull();
    expect(parseSize(`${CUSTOM_MAX + 1}x1080`)).toBeNull();
    expect(parseSize(`${CUSTOM_MIN}x${CUSTOM_MIN}`)).toEqual({ w: 160, h: 160 });
    expect(parseSize("1920x1080; rm -rf /")).toBeNull();
    expect(parseSize("")).toBeNull();
  });
});

describe("take window words and choices", () => {
  it("says which part of the take a shot shows", () => {
    expect(describeUse(row())).toBe("0.0–2.5 s of 4.5 s");
    expect(describeUse(row({ plan: { mode: "tail", in_s: 1.96, speed: 1, used_s: 2.5, unused_s: 1.96, frozen_s: 0 } }))).toBe("2.0–4.5 s of 4.5 s");
    expect(describeUse(row({ plan: { mode: "speed", in_s: 0, speed: 1.784, used_s: 4.46, unused_s: 0, frozen_s: 0 } }))).toContain("1.78× faster");
  });
  it("says when a short take is held, and when there is no take, a still or your own clip", () => {
    expect(describeUse(row({ take: { id: "t", output: "x", kind: "video", seconds: 1.5 }, plan: { mode: "head", in_s: 0, speed: 1, used_s: 1.5, unused_s: 0, frozen_s: 1 } }))).toContain("holds the last picture for 1.0 s");
    expect(describeUse(row({ take: null, plan: null }))).toBe("no take yet");
    expect(describeUse(row({ take: { id: "t", output: "x", kind: "image", seconds: 0 } }))).toBe("a moving still");
  });
  it("builds the choice the engine expects", () => {
    expect(choiceFor("head")).toEqual({ mode: "head" });
    expect(choiceFor("tail")).toEqual({ mode: "tail" });
    expect(choiceFor("window", 1.5)).toEqual({ mode: "window", in_s: 1.5 });
    expect(choiceFor("window", -3)).toEqual({ mode: "window", in_s: 0 });
    expect(choiceFor("speed")).toEqual({ mode: "speed", in_s: 0 });
  });
  it("offers a speed-up in bulk only where it is gentle", () => {
    const gentle = row({ shot: "A", slot_s: 3.6, take: { id: "a", output: "x", kind: "video", seconds: 4.0 } });          // 1.11×
    const harsh = row({ shot: "B", slot_s: 1.5, take: { id: "b", output: "x", kind: "video", seconds: 4.04 } });          // 2.7×
    const locked = row({ shot: "C", slot_s: 3.6, locked: true, take: { id: "c", output: "x", kind: "video", seconds: 4.0 } });
    expect(speedToFit(harsh)).toBeCloseTo(2.69, 1);
    expect(gentleShots([gentle, harsh, locked])).toEqual(["A"]);
  });
  it("shows the shots that lose the most first", () => {
    const rows = [row({ shot: "A", leftover_s: 0.5 }), row({ shot: "B", leftover_s: 2.5 }), row({ shot: "C", flags: [], leftover_s: 0 }), row({ shot: "D", leftover_s: 1 })];
    expect(needsAttention(rows).map((r) => r.shot)).toEqual(["B", "D", "A"]);
  });
});

describe("the take window panel", () => {
  it("lists a shot with what it shows, its choice, and the bulk actions", () => {
    const html = renderToStaticMarkup(<TakeWindowPanel dir="/p" rows={[row()]} onChanged={() => {}} />);
    expect(html).toContain("S08-05");
    expect(html).toContain("0.0–2.5 s of 4.5 s");
    expect(html).toContain("Use the end of each take");
    expect(html).toContain("From the start");
    expect(html).toContain("Fit by speed");
  });
  it("says so when nothing is left over", () => {
    const html = renderToStaticMarkup(<TakeWindowPanel dir="/p" rows={[row({ flags: [], leftover_s: 0 })]} onChanged={() => {}} />);
    expect(html).toContain("Every shot shows all of its take.");
  });
  it("offers the rest when there are many", () => {
    const rows = Array.from({ length: 9 }, (_, i) => row({ shot: `S01-0${i + 1}`, leftover_s: 1 + i / 10 }));
    const html = renderToStaticMarkup(<TakeWindowPanel dir="/p" rows={rows} onChanged={() => {}} />);
    expect(html).toContain("Show all 9 shots");
    expect(html.match(/class="tw-row"/g)?.length).toBe(6);
  });
});

describe("the preview plays what the export keeps (same arithmetic as the engine's fit.plan)", () => {
  it("starts at the beginning by default, and reports what is left over", () => {
    const p = planFit(2.5, 4.46);
    expect(p.in_s).toBe(0); expect(p.speed).toBe(1); expect(p.unused_s).toBeCloseTo(1.96); expect(p.frozen_s).toBe(0);
  });
  it("matches the engine for each choice (the same cases as test_fit.py)", () => {
    expect(planFit(2.5, 4.5, { mode: "tail" }).in_s).toBeCloseTo(2.0);
    expect(planFit(2.5, 4.5, { mode: "window", in_s: 1 }).in_s).toBe(1);
    expect(planFit(2.5, 4.5, { mode: "window", in_s: 99 }).in_s).toBeCloseTo(2.0);
    expect(planFit(2.5, 2.0, { mode: "window", in_s: 1 }).in_s).toBe(0);
    expect(planFit(2.5, 4.0, { mode: "speed" }).speed).toBeCloseTo(1.6);
    expect(planFit(1, 10, { mode: "speed" }).speed).toBe(4);
    expect(planFit(5, 2, { mode: "speed" }).speed).toBe(0.5);
    expect(planFit(3, 2).frozen_s).toBeCloseTo(1);
  });
  it("is safe against nonsense, as the engine is", () => {
    for (const bad of [null, undefined, { mode: "evil" } as never, { mode: "window", in_s: NaN }, { mode: "speed", speed: -3 }]) {
      const p = planFit(2.5, 4, bad as never);
      expect(p.in_s).toBeGreaterThanOrEqual(0); expect(p.in_s).toBeLessThanOrEqual(4); expect(p.speed).toBeGreaterThanOrEqual(0.5); expect(p.speed).toBeLessThanOrEqual(4);
    }
  });
});

import { AgentSheet, proposalText } from "../AgentSheet";
import type { AgentProposal } from "../api";

const prop = (over: Partial<AgentProposal> = {}): AgentProposal => ({ id: "p1", tool: "set_take_window", args: { shots: ["S08-05"], fit: { mode: "tail" } }, reason: "The hug is at the end.", status: "pending", actor: "agent:test", created: 1, ...over });

describe("agent suggestions", () => {
  it("say in words what applying would do", () => {
    expect(proposalText(prop())).toBe("Show S08-05 to the end");
    expect(proposalText(prop({ args: { shots: ["S01-01"], fit: { mode: "window", in_s: 1.5 } } }))).toBe("Show S01-01 from 1.5 s into its take");
    expect(proposalText(prop({ args: { shots: ["A", "B", "C", "D"], fit: { mode: "speed" } } }))).toBe("Show 4 shots (A, B, C…) fit by speed");
    expect(proposalText(prop({ tool: "clear_take_window", args: { shots: ["S01-01"] } }))).toContain("from the start of its take again");
    expect(proposalText(prop({ tool: "approve_take", args: { shot: "S02-01", take_id: "t" } }))).toBe("Approve a take for S02-01");
  });
  it("opens as a sheet that explains nothing has changed yet", () => {
    const html = renderToStaticMarkup(<AgentSheet dir="/p" onClose={() => {}} />);
    expect(html).toContain("Agent suggestions");
    expect(html).toContain("Nothing changes until you apply it");
  });
});

import { PacingPanel } from "../Pacing";
describe("the pacing panel", () => {
  it("shows nothing until it knows (and nothing for a project whose shots fit)", () => {
    expect(renderToStaticMarkup(<PacingPanel dir="/p" />)).toBe("");
  });
});
