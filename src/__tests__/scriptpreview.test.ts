import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { previewSummary } from "../ScriptSheet";

const scenes = (n: number) => Array.from({ length: n }, (_, i) => ({ number: i + 1, heading: `S${i}`, shots: 1, numbered: 1, hint: null, first: "" }));

describe("the script preview line", () => {
  it("says how many scenes and shots were found, and how many were numbered", () => {
    expect(previewSummary({ scenes: scenes(8), shots: 70, numbered_shots: 70, planned: null })).toBe("Found 8 scenes and 70 shots (70 numbered).");
    expect(previewSummary({ scenes: scenes(1), shots: 1, numbered_shots: 0, planned: null })).toBe("Found 1 scene and 1 shot.");
  });
  it("says what happens when they are put on the song, and that nothing is dropped", () => {
    const s = previewSummary({ scenes: scenes(8), shots: 70, numbered_shots: 70, planned: { shots: 64, per_scene: [], merged: 6, starts: [], ends: 196 } });
    expect(s).toContain("On the song: 64 shots, 6 very short ones joined to a neighbour");
    expect(s).toContain("nothing is dropped");
    expect(previewSummary({ scenes: scenes(2), shots: 5, numbered_shots: 5, planned: { shots: 5, per_scene: [], merged: 0, starts: [], ends: 10 } })).toBe("Found 2 scenes and 5 shots (5 numbered). On the song: 5 shots.");
  });
});
