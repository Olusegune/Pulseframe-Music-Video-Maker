import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(() => Promise.resolve(null)), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ revealItemInDir: vi.fn(), openUrl: vi.fn() }));

import { MakeMyFilmSheet } from "../MakeMyFilm";
import { capProblem, coverage, parseCap, spentFraction, stageLine, stageOf, usd, type FilmPlan, type FilmRun } from "../filmView";
import { TOOL_ORDER, railLayout } from "../railTools";

const plan: FilmPlan = { keyframes: 11, keyframe_usd: 0.4, keyframe_model: "Seedream 5.0 Pro", keyframe_provider: "kie", videos: 11, video_usd: 4.95, video_model: "Kling 3.0 Turbo", video_provider: "kie",
                         total_usd: 5.35, suggested_cap: 7, missing_references: 0, shots: 11 };

describe("money and the cap", () => {
  it("writes small prices with their third digit and others with cents", () => {
    expect(usd(4.2)).toBe("$4.20");
    expect(usd(0.045)).toBe("$0.045");
  });
  it("reads a typed cap and refuses what is not an amount", () => {
    expect(parseCap("$7.50")).toBe(7.5);
    expect(parseCap(" 1,000 ")).toBe(1000);
    for (const bad of ["", "lots", "0", "0.1", "-4", "NaN", "Infinity", "1e9", "5 dollars"]) expect(parseCap(bad), bad).toBeNull();
  });
  it("says what is wrong with a cap that is too small for even the keyframes, and nothing when it is fine", () => {
    expect(capProblem(plan, null)).toContain("Type how much");
    expect(capProblem(plan, 0.4)).toContain("not enough even for the keyframes");
    expect(capProblem(plan, 7)).toBe("");
  });
  it("says how much of the film a cap is expected to cover", () => {
    expect(coverage(plan, 8)).toBe("That covers the whole film.");
    expect(coverage(plan, 3)).toMatch(/about \d+ of 11 videos/);
    expect(coverage(plan, null)).toBe("");
  });
});

describe("where a run is", () => {
  const run = (o: Partial<FilmRun>): FilmRun => ({ cloud: true, described: 11, cap_usd: 7, spent_usd: 1.4, ...o });
  it("names the stage from what exists", () => {
    expect(stageOf(run({ active: true, with_keyframe: 4, with_video: 0 }))).toBe("keyframes");
    expect(stageOf(run({ active: true, with_keyframe: 11, with_video: 3 }))).toBe("videos");
    expect(stageOf(run({ active: true, with_keyframe: 11, with_video: 11 }))).toBe("export");
    expect(stageOf(run({ active: false, stopped: "cap" }))).toBe("stopped");
    expect(stageOf(run({ active: false, stopped: "done" }))).toBe("done");
  });
  it("says it in a line, and uses the engine's own words when it stopped", () => {
    expect(stageLine(run({ active: true, with_keyframe: 4, with_video: 0 }))).toBe("Making keyframes: 4 of 11.");
    expect(stageLine(run({ active: true, with_keyframe: 11, with_video: 3 }))).toBe("Making videos: 3 of 11.");
    expect(stageLine(run({ active: false, stopped: "cap", message: "Stopped at your $7.00 cap." }))).toBe("Stopped at your $7.00 cap.");
  });
  it("fills the spending bar between nothing and full", () => {
    expect(spentFraction(run({ spent_usd: 1.4, cap_usd: 7 }))).toBeCloseTo(0.2);
    expect(spentFraction(run({ spent_usd: 9, cap_usd: 7 }))).toBe(1);
    expect(spentFraction(run({ cap_usd: 0 }))).toBe(0);
    expect(spentFraction(run({ spent_usd: -3 }))).toBe(0);
  });
});

describe("the Make my film sheet", () => {
  it("says what it does and that nothing is charged until Start, before it has loaded", () => {
    const html = renderToStaticMarkup(<MakeMyFilmSheet dir="C:/p" onClose={() => {}} />);
    expect(html).toContain("Make my film");
    expect(html).toContain("You set the most it may spend");
    expect(html).toContain("Nothing is charged until you press Start");
  });
  it("shows the price of each part and a start button that names the limit, when it has a plan", () => {
    const html = renderToStaticMarkup(<MakeMyFilmSheet dir="C:/p" onClose={() => {}} initial={{ plan }} />);
    expect(html).toContain("Keyframes");
    expect(html).toContain("Kling 3.0 Turbo");
    expect(html).toContain("about $5.35");
    expect(html).toContain("Start, for up to $7.00");
  });
  it("warns when the characters' reference pictures are missing", () => {
    const html = renderToStaticMarkup(<MakeMyFilmSheet dir="C:/p" onClose={() => {}} initial={{ plan: { ...plan, missing_references: 3 } }} />);
    expect(html).toContain("3 reference pictures are not made yet");
  });
});

describe("the rail", () => {
  it("has Make my film under More, needing a plan", () => {
    expect(TOOL_ORDER).toContain("film");
    expect(railLayout({ hasPlan: false, phase: "plan" }).shown).not.toContain("film");
    expect(railLayout({ hasPlan: true, phase: "keyframes" }).more).toContain("film");
  });
});
