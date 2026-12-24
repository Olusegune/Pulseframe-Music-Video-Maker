import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(() => Promise.resolve(null)), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

import { EditCutsSheet } from "../EditCuts";
import { clock, cutLabel, cutNote, recipeSummary } from "../editView";
import { TOOLS_FOR, TOOL_ORDER, railLayout } from "../railTools";

describe("times and cuts in plain words", () => {
  it("writes a time in seconds, or minutes and seconds past a minute", () => {
    expect(clock(2.5)).toBe("2.50 s");
    expect(clock(75.25)).toBe("1:15.25");
    expect(clock(Number.NaN)).toBe("–");
  });
  it("names a cut by the two shots and where it is", () => {
    expect(cutLabel({ left: "S01-01", right: "S01-02", at: 3.2, left_s: 3.2, right_s: 2.9 })).toBe("S01-01 → S01-02 at 3.20 s");
  });
  it("says why a cut cannot move further when a shot is at its shortest, and nothing otherwise", () => {
    expect(cutNote({ left: "A", right: "B", at: 1, left_s: 0.5, right_s: 3 }, 0.5)).toContain("A is at its shortest");
    expect(cutNote({ left: "A", right: "B", at: 1, left_s: 2, right_s: 0.52 }, 0.5)).toContain("B is at its shortest");
    expect(cutNote({ left: "A", right: "B", at: 1, left_s: 2, right_s: 3 }, 0.5)).toBe("");
  });
});

describe("a shot's treatment in a line", () => {
  it("says none, backwards, still, or both", () => {
    expect(recipeSummary(undefined)).toBe("none");
    expect(recipeSummary({})).toBe("none");
    expect(recipeSummary({ reverse: true })).toBe("played backwards");
    expect(recipeSummary({ freeze: { where: "end", seconds: 0.8 } })).toBe("still for 0.8 s at the end");
    expect(recipeSummary({ reverse: true, freeze: { where: "start", seconds: 1 } })).toBe("played backwards, still for 1 s at the start");
  });
});

describe("close-ups on the beat in a line", () => {
  it("says how often they come", () => {
    expect(recipeSummary({ punch: { every: "beat", zoom: 1.2 } })).toBe("close-ups every beat");
    expect(recipeSummary({ punch: { every: "2bars", zoom: 1.2 } })).toBe("close-ups every two bars");
  });
});

describe("the Edit cuts sheet", () => {
  const html = renderToStaticMarkup(<EditCutsSheet dir="C:/p" onClose={() => {}} />);
  it("promises that the film and the song keep their length and that nothing is touched, before it has loaded", () => {
    expect(html).toContain("Edit cuts");
    expect(html).toContain("keep their exact length");
    expect(html).toContain("no take is touched");
  });
});

describe("the rail", () => {
  it("has Edit cuts as a tool that needs a plan, in the video step, within the five-tool limit", () => {
    expect(TOOL_ORDER).toContain("cuts");
    expect(TOOLS_FOR.video).toContain("cuts");
    expect(TOOLS_FOR.video.length).toBeLessThanOrEqual(5);
    expect(railLayout({ hasPlan: false, phase: "plan" }).shown).not.toContain("cuts");
    expect(railLayout({ hasPlan: true, phase: "keyframes" }).more).toContain("cuts");
  });
});
