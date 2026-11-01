import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(() => Promise.resolve(null)), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

import { FILTERS, PresetLibrarySheet, PresetThumb, filterPresets, keyLabel, planSummary, statusText, thumbSrc, thumbStyle, toggleInStack, valueText } from "../PresetLibrary";
import type { PresetRow } from "../api";
import { TOOL_ORDER, railLayout } from "../railTools";

const row = (over: Partial<PresetRow> = {}): PresetRow => ({ id: "a", type: "visual", group: "Visual", name: "Anime", description: "Clean line art", use: "stories", version: 1, includes: [], settings: {}, complexity: 1,
  mine: false, favorite: false, recent: false, in_stack: false, suggested: null, ...over });

describe("how presets are shown", () => {
  it("gives every preset its own repeatable colour", () => {
    expect(thumbStyle("ballad")).toEqual(thumbStyle("ballad"));
    expect(thumbStyle("ballad")).not.toEqual(thumbStyle("anime_look"));
    expect(thumbStyle("x").background).toContain("linear-gradient");
  });
  it("names a setting and a status in words", () => {
    expect(keyLabel("acting")).toBe("Acting style");
    expect(keyLabel("controls")).toBe("Performance controls");
    expect(statusText("yours")).toBe("Yours: kept");
    expect(statusText("same")).toBe("Already so");
  });
  it("writes a value in words: a look by its name, controls as a list", () => {
    expect(valueText("look", "cinematic-storybook-25d", { "cinematic-storybook-25d": "Cinematic Storybook 2.5D" })).toBe("Cinematic Storybook 2.5D");
    expect(valueText("look", "x")).toBe("x");
    expect(valueText("controls", { intensity: -1, movement: "reduce" })).toBe("intensity -1, movement reduce");
    expect(valueText("controls", {})).toBe("none");
    expect(valueText("delivery", { export: "youtube" })).toBe("Youtube");
    expect(valueText("acting", null)).toBe("not chosen");
  });
  it("sums up a preview in a line", () => {
    expect(planSummary([{ status: "new" }, { status: "new" }, { status: "yours" }, { status: "same" }])).toBe("2 will change · 1 of yours will be kept · 1 already so");
    expect(planSummary([{ status: "same" }])).toBe("1 already so");
    expect(planSummary([])).toBe("Nothing to change.");
  });
});

describe("the stack", () => {
  it("adds in order, removes, and ignores nothing twice", () => {
    expect(toggleInStack([], "a")).toEqual(["a"]);
    expect(toggleInStack(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleInStack(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("browsing", () => {
  const rows = [row({ id: "a", name: "Anime" }), row({ id: "b", name: "Ballad", type: "treatment", suggested: { score: 3, why: "x" } }), row({ id: "c", name: "Mine one", mine: true, favorite: true, type: "custom" }),
    row({ id: "d", name: "Pop", type: "treatment", suggested: { score: 1, why: "y" }, description: "bright and open" })];
  it("filters by kind, favourites and mine", () => {
    expect(filterPresets(rows, "visual", "").map((r) => r.id)).toEqual(["a"]);
    expect(filterPresets(rows, "favorites", "").map((r) => r.id)).toEqual(["c"]);
    expect(filterPresets(rows, "mine", "").map((r) => r.id)).toEqual(["c"]);
    expect(filterPresets(rows, "all", "").length).toBe(4);
  });
  it("puts the presets suggested for the song first, best first, and only suggests", () => {
    expect(filterPresets(rows, "treatment", "").map((r) => r.id)).toEqual(["b", "d"]);
    expect(filterPresets(rows, "all", "").slice(0, 2).map((r) => r.id)).toEqual(["b", "d"]);
  });
  it("searches names, descriptions and uses", () => {
    expect(filterPresets(rows, "all", "BRIGHT").map((r) => r.id)).toEqual(["d"]);
    expect(filterPresets(rows, "all", "  ballad ").map((r) => r.id)).toEqual(["b"]);
    expect(filterPresets(rows, "all", "zzz")).toEqual([]);
  });
  it("offers every kind the engine has", () => {
    const ids = FILTERS.map((f) => f.id);
    for (const k of ["production", "treatment", "performance", "visual", "delivery", "favorites", "mine"]) expect(ids).toContain(k);
  });
});

describe("the sheet", () => {
  const html = renderToStaticMarkup(<PresetLibrarySheet dir="d" onClose={() => {}} />);
  it("promises that choosing a preset makes and charges nothing", () => {
    expect(html).toContain("Choosing one never makes, regenerates or charges anything");
  });
  it("is a dialog with a labelled kind filter, a search and a stack", () => {
    expect(html).toContain('aria-label="Kind of preset"');
    expect(html).toContain('aria-label="Search presets"');
    expect(html).toContain('aria-label="Your stack"');
    expect(html).toContain("Preview changes");
  });
  it("is one press away under More, and needs a shot plan", () => {
    expect(TOOL_ORDER).toContain("presets");
    expect(railLayout({ hasPlan: true, phase: "keyframes" }).more).toContain("presets");
    expect(railLayout({ hasPlan: false, phase: "plan" }).more).not.toContain("presets");
  });
});

describe("a card's picture", () => {
  it("looks for the preset's own image and keeps a colour tile underneath", () => {
    expect(thumbSrc("ballad")).toBe("presets/ballad.webp");
    const html = renderToStaticMarkup(<PresetThumb id="ballad" kind="treatment" />);
    expect(html).toContain('src="presets/ballad.webp"');
    expect(html).toContain("linear-gradient");              // the tile is always there, so a missing picture never leaves a hole
    expect(html).toContain("music");                        // a music treatment is labelled music
    expect(html).toContain('alt=""');                       // decorative: the card's own text names the preset
  });
});
