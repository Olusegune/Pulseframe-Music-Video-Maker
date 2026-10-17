import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { energyLabel, moveMeta, planSummary } from "../DanceStudio";

describe("Dance Studio wording", () => {
  it("names the energy", () => {
    expect([2, 5, 8, 10].map(energyLabel)).toEqual(["gentle", "medium", "lively", "high energy"]);
  });
  it("describes a move in one line, and says when a description is only a draft", () => {
    expect(moveMeta({ bpm: [95, 118], energy: 7, mode: "both", confidence: "known" })).toBe("95–118 BPM · lively · solo or group");
    expect(moveMeta({ bpm: [60, 100], energy: 3, mode: "solo", confidence: "draft" })).toBe("60–100 BPM · gentle · solo · draft description");
    expect(moveMeta({ bpm: [60, 100], energy: 3, mode: "group", confidence: "yours" })).toContain("added by you");
  });
  it("summarises a design in plain words", () => {
    const s = planSummary({ signature: { id: "a", name: "Shaku Shaku" }, shots: 62, end_poses: 41, moves_used: 14, seconds_per_8_count: 4.4 });
    expect(s).toContain("62 shots with 14 different moves");
    expect(s).toContain("Shaku Shaku is the signature move");
    expect(s).toContain("41 shots have an end pose");
    expect(planSummary({ signature: { id: "a", name: "A" }, shots: 1, end_poses: 0, moves_used: 1, seconds_per_8_count: 4 })).toBe("Designed 1 shot with 1 different move. A is the signature move of the chorus.");
  });
});
