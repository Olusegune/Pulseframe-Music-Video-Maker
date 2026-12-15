import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { countLine, energyLabel, filterMoves, moveMeta, planSummary } from "../DanceStudio";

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
  it("filters by energy and by who it suits, where a solo-or-group move suits both", () => {
    const m = [{ id: "a", energy: 2, mode: "solo" as const }, { id: "b", energy: 5, mode: "both" as const }, { id: "c", energy: 7, mode: "group" as const }, { id: "d", energy: 10, mode: "both" as const }];
    const ids = (f: Parameters<typeof filterMoves>[1]) => filterMoves(m, f).map((x) => x.id);
    expect(ids({ energy: "", use: "" })).toEqual(["a", "b", "c", "d"]);
    expect(ids({ energy: "gentle", use: "" })).toEqual(["a"]);
    expect(ids({ energy: "lively", use: "" })).toEqual(["c"]);
    expect(ids({ energy: "high energy", use: "" })).toEqual(["d"]);
    expect(ids({ energy: "", use: "solo" })).toEqual(["a", "b", "d"]);
    expect(ids({ energy: "", use: "group" })).toEqual(["b", "c", "d"]);
    expect(ids({ energy: "high energy", use: "solo" })).toEqual(["d"]);
    expect(ids({ energy: "gentle", use: "group" })).toEqual([]);
  });
  it("counts what is shown against what the library holds", () => {
    expect(countLine(3, [{ moves: 5 }, { moves: 4 }])).toBe("3 of 9 moves shown · 2 traditions");
    expect(countLine(9, [{ moves: 5 }, { moves: 4 }])).toBe("9 moves in 2 traditions");
  });
});
