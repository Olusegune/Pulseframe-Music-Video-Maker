import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(() => Promise.resolve(null)), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

import { ColourStudioSheet } from "../ColourStudio";
import { gradeSummary, isEmptyGrade, scopeKey, SLIDER_GROUPS, withValue } from "../gradeView";
import { TOOLS_FOR, TOOL_ORDER, railLayout } from "../railTools";

describe("a slider change becomes a grade", () => {
  it("keeps a changed number and drops one that is back at its default", () => {
    const a = withValue({}, "exposure", 0.5, 0);
    expect(a).toEqual({ exposure: 0.5 });
    expect(withValue(a, "exposure", 0, 0)).toEqual({});
    expect(isEmptyGrade(withValue(a, "exposure", 0, 0))).toBe(true);
  });
  it("leaves the other numbers and the LUT alone", () => {
    const g = withValue({ contrast: 0.2, lut: { id: "0123456789abcdef", intensity: 0.5 } }, "tint", -0.1, 0);
    expect(g).toEqual({ contrast: 0.2, tint: -0.1, lut: { id: "0123456789abcdef", intensity: 0.5 } });
  });
  it("an 'off' flag alone is still an empty grade", () => { expect(isEmptyGrade({ off: true })).toBe(true); });
  it("every slider has a distinct key", () => {
    const keys = SLIDER_GROUPS.flatMap((g) => g.keys.map((k) => k.key));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(15);
  });
});

describe("where a grade is saved", () => {
  it("is nothing for the film, the scene number for a scene and the shot id for a shot", () => {
    expect(scopeKey("film", "2", "S01-01")).toBe("");
    expect(scopeKey("scene", "2", "S01-01")).toBe("2");
    expect(scopeKey("shot", "2", "S01-01")).toBe("S01-01");
  });
});

describe("a grade in plain words", () => {
  it("names each change with its direction, and the LUT", () => {
    expect(gradeSummary({ exposure: 0.5, contrast: -0.2, lut: { id: "0123456789abcdef", intensity: 0.8 } })).toBe("exposure +0.5, contrast −0.2, a LUT at 80%");
    expect(gradeSummary({})).toBe("no change");
    expect(gradeSummary({ lift_rgb: [0, 0, 0.2] })).toBe("colour balance");
  });
});

describe("the Colour Studio sheet", () => {
  const html = renderToStaticMarkup(<ColourStudioSheet dir="C:/p" onClose={() => {}} />);
  it("says what it does and that it never touches a take, before anything has loaded", () => {
    expect(html).toContain("Colour Studio");
    expect(html).toContain("It never changes a take");
    expect(html).toContain("Free.");
  });
});

describe("the rail", () => {
  it("has Colour Studio as a tool that needs a plan, in the export step, and within the five-tool limit", () => {
    expect(TOOL_ORDER).toContain("grade");
    expect(TOOLS_FOR.export).toContain("grade");
    expect(TOOLS_FOR.export.length).toBeLessThanOrEqual(5);
    expect(railLayout({ hasPlan: false, phase: "plan" }).shown).not.toContain("grade");
    expect(railLayout({ hasPlan: true, phase: "keyframes" }).more).toContain("grade");
  });
});
