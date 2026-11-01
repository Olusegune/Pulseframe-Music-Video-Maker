import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(() => Promise.resolve(null)), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

import { PENDING_KEY, clearPending, pendingLabel, readPending, resolveStack, writePending, type StorageLike } from "../pendingPresets";
import { PresetLibrarySheet } from "../PresetLibrary";

const fake = (): StorageLike & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; } };
};

describe("presets chosen before a song", () => {
  it("keeps the stack in order and gives it back", () => {
    const s = fake();
    writePending(["ballad", "cinematic_storybook_2_5d"], s);
    expect(readPending(s)).toEqual(["ballad", "cinematic_storybook_2_5d"]);
  });
  it("forgets it when cleared or emptied", () => {
    const s = fake();
    writePending(["ballad"], s);
    clearPending(s);
    expect(s.data[PENDING_KEY]).toBeUndefined();
    expect(readPending(s)).toEqual([]);
    writePending(["ballad"], s);
    writePending([], s);
    expect(readPending(s)).toEqual([]);
  });
  it("reads only well-formed ids from whatever is stored, never crashes, and keeps at most 20", () => {
    const s = fake();
    s.setItem(PENDING_KEY, JSON.stringify(["ballad", 5, null, "Bad Id", "../x", "ok_one", { a: 1 }]));
    expect(readPending(s)).toEqual(["ballad", "ok_one"]);
    s.setItem(PENDING_KEY, "{not json");
    expect(readPending(s)).toEqual([]);
    s.setItem(PENDING_KEY, JSON.stringify({ a: 1 }));
    expect(readPending(s)).toEqual([]);
    writePending(Array.from({ length: 40 }, (_, i) => `p${i}x`), s);
    expect(readPending(s).length).toBe(20);
  });
  it("is not an error when storage is blocked or missing", () => {
    const blocked: StorageLike = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    expect(readPending(blocked)).toEqual([]);
    expect(() => writePending(["ballad"], blocked)).not.toThrow();
    expect(() => clearPending(blocked)).not.toThrow();
  });
  it("names the stack for Home and skips ids the catalogue no longer has", () => {
    expect(pendingLabel(["a", "gone", "b"], { a: "Ballad", b: "Storybook" })).toBe("Ballad + Storybook");
    expect(pendingLabel(["gone"], {})).toBe("");
  });
});

describe("what a stack would set, before there is a project", () => {
  const rows = [
    { id: "restrained", includes: [], settings: { acting: "restrained", controls: { intensity: -1 } } },
    { id: "natural", includes: [], settings: { acting: "natural" } },
    { id: "narrative", includes: ["natural", "youtube"], settings: {} },
    { id: "youtube", includes: [], settings: { delivery: { export: "youtube" }, aspect: "16:9" } },
    { id: "storybook", includes: [], settings: { look: "cinematic-storybook-25d" } },
    { id: "loop", includes: ["loop"], settings: { look: "x" } },
  ];
  it("lays included presets down first and lets later ones win", () => {
    const r = resolveStack(rows, ["narrative", "restrained"]);
    expect(Object.fromEntries(r.map((x) => [x.key, x.by]))).toEqual({ acting: "restrained", delivery: "youtube", aspect: "youtube", controls: "restrained" });
  });
  it("a preset's own settings beat the ones it includes", () => {
    const r = resolveStack([{ id: "a", includes: ["b"], settings: { acting: "dramatic" } }, { id: "b", includes: [], settings: { acting: "natural", look: "anime" } }], ["a"]);
    expect(r.find((x) => x.key === "acting")).toEqual({ key: "acting", value: "dramatic", by: "a" });
    expect(r.find((x) => x.key === "look")?.by).toBe("b");
  });
  it("copes with an unknown id and a preset that includes itself", () => {
    expect(resolveStack(rows, ["nope"])).toEqual([]);
    expect(resolveStack(rows, ["loop"]).map((x) => x.key)).toEqual(["look"]);
  });
});

describe("the preset sheet before a project exists", () => {
  const html = renderToStaticMarkup(<PresetLibrarySheet dir={null} onClose={() => {}} onUse={() => {}} />);
  it("offers to use the stack for the next song and nothing that needs a project", () => {
    expect(html).toContain("Use for my next song");
    expect(html).toContain("they are applied to your next project");
    for (const needs of ["Preview changes", "Undo last", "Keep as my preset", "Import a preset file"]) expect(html).not.toContain(needs);
  });
  it("still promises that nothing is made or charged", () => {
    expect(html).toContain("Choosing one never makes, regenerates or charges anything");
  });
});
