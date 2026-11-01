import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(() => Promise.resolve(null)), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

import { MotionSheet } from "../MotionPresets";
import { defaults, missing, planLine, toSend } from "../motionView";
import type { MotionPreset } from "../api";
import { TOOL_ORDER, railLayout } from "../railTools";

const title: MotionPreset = {
  id: "title_card", name: "Title card", kind: "title", description: "x",
  options: [{ key: "title", label: "Title", type: "text", required: true }, { key: "at", label: "Starts at", type: "number", default: 0.5 }, { key: "hold", label: "Stays", type: "number", default: null },
            { key: "upper", label: "Capitals", type: "bool" }, { key: "color", label: "Colour", type: "colour", default: "#ffffff" }],
};

describe("a preset's form", () => {
  it("starts with each option's own default and empty text for a required one", () => {
    expect(defaults(title)).toEqual({ title: "", at: 0.5, hold: null, upper: false, color: "#ffffff" });
  });
  it("sends numbers as numbers and leaves an empty or unreadable number out, so the engine's own default applies", () => {
    expect(toSend(title, { title: "Hi", at: "2.5", hold: "", upper: true, color: "#ff0000" })).toEqual({ title: "Hi", at: 2.5, upper: true, color: "#ff0000" });
    expect(toSend(title, { title: "Hi", at: "soon", hold: null, upper: false, color: "#fff" })).toEqual({ title: "Hi", upper: false, color: "#fff" });
  });
  it("names the required options that are still empty", () => {
    expect(missing(title, defaults(title)).map((o) => o.key)).toEqual(["title"]);
    expect(missing(title, { ...defaults(title), title: "  " }).length).toBe(1);
    expect(missing(title, { ...defaults(title), title: "Exit Plan" })).toEqual([]);
  });
});

describe("what a plan says", () => {
  it("counts the layers and what they replace", () => {
    expect(planLine(1, 0)).toBe("1 layer");
    expect(planLine(64, 0)).toBe("64 layers");
    expect(planLine(4, 4)).toBe("4 layers, replacing 4 from the same preset or lyrics look");
  });
});

describe("the Motion sheet", () => {
  const html = renderToStaticMarkup(<MotionSheet dir="C:/p" onClose={() => {}} />);
  it("says it makes ordinary layers you can change, is free, and shows what it will make first, before it has loaded", () => {
    expect(html).toContain("Motion");
    expect(html).toContain("ordinary layers");
    expect(html).toContain("You see what would be made first");
    expect(html).toContain("Free.");
  });
});

describe("the rail", () => {
  it("has Motion under More, needing a plan", () => {
    expect(TOOL_ORDER).toContain("motion");
    expect(railLayout({ hasPlan: false, phase: "plan" }).shown).not.toContain("motion");
    expect(railLayout({ hasPlan: true, phase: "keyframes" }).more).toContain("motion");
  });
});
