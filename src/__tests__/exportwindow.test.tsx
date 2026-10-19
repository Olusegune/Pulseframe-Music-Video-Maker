import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import exportSource from "../../analysis/pulseframe_analysis/export.py?raw";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

import { CUSTOM_MAX, CUSTOM_MIN, EXPORT_PRESETS, parseSize, presetForAspect } from "../exportPresets";
import { choiceFor, completeness, describeUse, gentleShots, needsAttention, planFit, speedToFit, windowForBeat } from "../takeWindowMath";
import { TakeWindowPanel } from "../TakeWindow";
import type { FitRow, ValidationReport } from "../api";
import { ValidationResult } from "../Export";
import { hoverPlay } from "../Takes";
import { claudeCodeCommand } from "../AgentSheet";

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

describe("the export validator's summary and the hover preview", () => {
  const v: ValidationReport = { status: "warn", summary: "Footage left out: 3.0 s is left out of 2 shots.", lost_s: 3, checks: [
    { id: "duration", title: "Film length against the song", status: "pass", summary: "1920 pictures.", details: [] },
    { id: "lost", title: "Footage left out", status: "warn", summary: "3.0 s left out, 1 with no decision.", details: [{ shot: "S08-05" }] }] };
  it("says what needs a look and keeps the detail behind a click", () => {
    const html = renderToStaticMarkup(<ValidationResult v={v} />);
    expect(html).toContain("a few things to look at");
    expect(html).toContain("Show the checks");
    expect(html).not.toContain("Film length against the song");     // closed: the checks themselves are not listed
  });
  it("says plainly when everything matches", () => {
    expect(renderToStaticMarkup(<ValidationResult v={{ ...v, status: "pass", summary: "All eight checks passed." }} />)).toContain("the film matches the plan");
  });
  it("plays a take's picture on hover and puts it back on leave", () => {
    const calls: string[] = [];
    const video = { currentTime: 0.3, play: () => { calls.push("play"); return Promise.resolve(); }, pause: () => calls.push("pause") };
    const button = { querySelector: () => video } as unknown as HTMLElement;
    hoverPlay(button, true);
    expect(calls).toEqual(["play"]);
    hoverPlay(button, false);
    expect(calls).toEqual(["play", "pause"]);
    expect(video.currentTime).toBe(0.3);
  });
});

describe("getting complete shots", () => {
  it("shows the part of a take that holds the beat that was kept", () => {
    expect(windowForBeat(2.5, 4.46, 2, 3)).toEqual({ mode: "tail" });                  // the last beat is the end of the take
    expect(windowForBeat(2.0, 4.04, 0, 2)).toEqual({ mode: "head" });                  // the first is its start
    expect(windowForBeat(1.5, 6, 1, 3)).toEqual({ mode: "window", in_s: 2 });         // the middle of three starts a third of the way in
    expect(windowForBeat(2.0, 3.0, 1, 4)).toEqual({ mode: "window", in_s: 0.75 });
    expect(windowForBeat(2.0, 0, 1, 2)).toEqual({ mode: "head" });                     // no take to place anything in
  });
  it("counts shots that show all of their take, part of it, and what has a choice", () => {
    const base = { take: { id: "t", output: "x", kind: "video", seconds: 4 } } as const;
    const rows = [row({ ...base, flags: [] }), row({ ...base, flags: ["unused"] }), row({ ...base, flags: ["unused"], fit: { mode: "tail" } }), row({ take: null, flags: ["no_take"] })];
    expect(completeness(rows)).toEqual({ videos: 3, whole: 1, partial: 2, decided: 1 });
  });
  it("tells the person plainly what the numbers mean", () => {
    const rows = [row({ flags: ["unused"] })];
    const html = renderToStaticMarkup(<TakeWindowPanel dir="/p" rows={rows} onChanged={() => {}} />);
    expect(html).toContain("0 of 1 shots show all of their take");
    expect(html).toContain("spare footage");
  });
});

describe("connecting an AI program", () => {
  it("names a render, its provider and its price, so the filmmaker knows what Apply spends", () => {
    const p = { id: "a", tool: "render_shots", args: { shots: ["S08-05"], provider: "fal", model: "x/y" }, reason: "", status: "pending", actor: "agent:web", created: 0, cost: { usd: 0.4, shots: 1, provider: "fal" } } as never;
    expect(proposalText(p)).toBe("Render S08-05 on fal (x/y): about $0.40");
  });
  it("gives one command that adds this project to Claude Code, with the paths quoted", () => {
    const cmd = claudeCodeCommand({ python: "C:\Py\python.exe", engine: "C:\eng", project: "C:\My Films\Exit Plan", ready: true, desktop_config: "", http_command: "" });
    expect(cmd).toContain('claude mcp add pulseframe');
    expect(cmd).toContain('serve "C:\My Films\Exit Plan"');
    expect(cmd).toContain('"C:\Py\python.exe" -m pulseframe_analysis.agentapi');
  });
});

import { draftModel, draftNote, draftPinsKey, lowestResolution } from "../fastDraft";
describe("Fast draft", () => {
  const manifest = (name: string, enumv: (string | number)[]) => ({ provider: "kie", model: "bytedance/seedance-2", title: "Seedance 2", category: "video", ref_syntax: null, roles: { resolution: name },
    inputs: [{ name, type: "string", enum: enumv }] } as never);
  it("swaps only for a quicker sibling that is known to do the same job", () => {
    expect(draftModel("kie", "bytedance/seedance-2")).toBe("bytedance/seedance-2-mini");
    expect(draftModel("kie", "kling-3.0/video")).toBeNull();                   // no known equal: the model is kept
    expect(draftModel("fal", "bytedance/seedance-2")).toBeNull();              // another provider: not assumed
  });
  it("asks for the model's smallest size, whatever it calls them", () => {
    expect(lowestResolution(manifest("resolution", ["1080p", "480p", "720p"]))).toEqual({ resolution: "480p" });
    expect(lowestResolution(manifest("size", ["1080P", "768P"]))).toEqual({ size: "768P" });
    expect(lowestResolution(manifest("resolution", []))).toEqual({});
    expect(lowestResolution(null)).toEqual({});
  });
  it("gives the same answer for a new manifest object that says the same thing, so a reading never looks like a change", () => {
    const a = manifest("resolution", ["480p", "720p"]), b = manifest("resolution", ["480p", "720p"]);
    expect(a).not.toBe(b);
    expect(draftPinsKey(true, a, "bytedance/seedance-2")).toBe(draftPinsKey(true, b, "bytedance/seedance-2"));
    expect(draftPinsKey(false, a, "bytedance/seedance-2")).toBe("{}");
    expect(draftPinsKey(true, a, "some/other-model")).toBe("{}");               // a manifest of another model adds nothing
    expect(draftPinsKey(true, null, "bytedance/seedance-2")).toBe("{}");
  });
  it("says in words what it does", () => {
    expect(draftNote("kie", "bytedance/seedance-2", manifest("resolution", ["480p", "720p"]))).toBe("Quick look: seedance-2-mini instead of seedance-2, smallest size (480p).");
    expect(draftNote("kie", "kling-3.0/video", null)).toBe("Quick look: the same model, its usual size.");
  });
});

import { addSpend, shotSpend, spendLabel, spendTitle } from "../shotCost";
describe("what a shot has cost", () => {
  const v = (cost: number | null, unit?: string, kind = "video", extra: Record<string, unknown> = {}) => ({ cost, cost_unit: unit ?? null, kind, state: "ready", estimate_usd: null, ...extra });
  it("adds dollars and credits apart, never together, and counts takes and pictures", () => {
    const s = shotSpend([v(0.9), v(0.45), v(32, "credits"), v(16, "credits", "image"), v(null), v(0), v(Number.NaN)]);
    expect(s).toEqual({ usd: 1.35, credits: 48, videos: 3, pictures: 1, estimated: false });
    expect(spendLabel(s)).toBe("$1.35 + 48 cr");
  });
  it("says nothing when nothing was spent", () => {
    expect(spendLabel(shotSpend([v(null), v(0)]))).toBeNull();
    expect(spendTitle(shotSpend([]))).toBe("Nothing has been spent on this shot yet.");
  });
  it("shows whole dollars once it is ten or more, credits rounded", () => {
    expect(spendLabel({ usd: 12.4, credits: 0, videos: 1, pictures: 0, estimated: false })).toBe("$12");
    expect(spendLabel({ usd: 0, credits: 31.6, videos: 1, pictures: 0, estimated: false })).toBe("32 cr");
  });
  it("uses the estimate for a finished take whose provider reports no price, and says it is about", () => {
    const s = shotSpend([v(null, undefined, "video", { estimate_usd: 0.9 }), v(null, undefined, "video", { estimate_usd: 0.9, state: "failed" }), v(32, "credits")]);
    expect(s).toMatchObject({ usd: 0.9, credits: 32, videos: 2, estimated: true });                  // a failed take was not billed
    expect(spendLabel(s)).toBe("≈$0.90 + 32 cr");
    expect(spendTitle(s)).toContain("≈ marks the estimate");
  });
  it("the tooltip names what was bought and the project's total", () => {
    const s = shotSpend([v(32, "credits"), v(16, "credits", "image")]);
    const t = spendTitle(s, addSpend(s, shotSpend([v(0.5)])));
    expect(t).toContain("48 cr (1 video take and 1 picture)");
    expect(t).toContain("The whole project so far: $0.50 + 48 cr.");
  });
});

vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ requestUserAttention: async () => {} }), UserAttentionType: { Informational: 2 } }));
import { doneMessage, shouldNotify } from "../notify";
describe("telling you when renders are done", () => {
  it("only when it is wanted and you are not looking at the window", () => {
    expect(shouldNotify({ enabled: true, focused: false, visible: true })).toBe(true);
    expect(shouldNotify({ enabled: true, focused: true, visible: false })).toBe(true);          // minimised or on another desktop
    expect(shouldNotify({ enabled: true, focused: true, visible: true })).toBe(false);          // the toast in the window says it
    expect(shouldNotify({ enabled: false, focused: false, visible: false })).toBe(false);       // switched off
  });
  it("says what came out, and where to look when something failed", () => {
    expect(doneMessage(11, 0)).toEqual({ title: "Renders finished", body: "11 ready. Review shows what needs a second look." });
    expect(doneMessage(9, 2).title).toBe("Renders finished, with problems");
    expect(doneMessage(9, 2).body).toBe("9 ready, 2 failed. The failed ones are listed in the Render queue with the reason.");
    expect(doneMessage(0, 0).body).toBe("Your renders have finished.");
  });
});

import { checkSummary, groupItems } from "../Checkup";
describe("Check my video", () => {
  const item = (level: "fix" | "look" | "note", id: string) => ({ id, kind: "x", level, title: id, detail: "", shots: [], more: 0 });
  it("lists what to fix, then what to look at, then notes, and drops empty groups", () => {
    const g = groupItems([item("note", "n"), item("fix", "f"), item("look", "l1"), item("look", "l2")]);
    expect(g.map((x) => [x.title, x.items.map((i) => i.id)])).toEqual([["Fix first", ["f"]], ["Worth a look", ["l1", "l2"]], ["For your information", ["n"]]]);
    expect(groupItems([item("look", "l")]).map((x) => x.level)).toEqual(["look"]);
    expect(groupItems([])).toEqual([]);
  });
  it("says it in one sentence", () => {
    expect(checkSummary({ clean: false, summary: { fix: 1, look: 3, note: 0 } })).toBe("1 to fix · 3 worth a look");
    expect(checkSummary({ clean: false, summary: { fix: 0, look: 0, note: 2 } })).toBe("2 for your information");
    expect(checkSummary({ clean: true, summary: { fix: 0, look: 0, note: 0 } })).toBe("Nothing to fix. Every free check came back clean.");
  });
});
