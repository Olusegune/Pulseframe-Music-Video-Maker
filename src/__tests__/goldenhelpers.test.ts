import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { finishText } from "../Routing";

describe("what finishing would cost, in words", () => {
  it("says free, a price, an approximate price, or why there is none", () => {
    expect(finishText({ usd: 0, free: true, approx: false, reason: "" }, 12)).toBe("To finish 12 shots: free");
    expect(finishText({ usd: 7.5, free: false, approx: false, reason: "" }, 1)).toBe("To finish 1 shot: about $7.50");
    expect(finishText({ usd: 30, free: false, approx: true, reason: "" }, 40)).toBe("To finish 40 shots: about at most $30.00");
    expect(finishText({ usd: null, free: false, approx: false, reason: "Add a key in Settings." }, 3)).toBe("Add a key in Settings.");
    expect(finishText({ usd: null, free: false, approx: false, reason: "" }, 3)).toBe("No price yet");
  });
});
