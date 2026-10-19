import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { integritySummary } from "../Integrity";

describe("the shot integrity summary", () => {
  it("says when everything adds up", () => {
    expect(integritySummary({ shots: new Array(28).fill({}), with_issues: 0 }, { flagged: 0 })).toContain("All 28 shots add up");
    expect(integritySummary({ shots: [], with_issues: 0 }, { flagged: 0 })).toBe("There are no shots yet.");
  });
  it("says how many shots cannot show their actions and how many have something to look at", () => {
    expect(integritySummary({ shots: new Array(28).fill({}), with_issues: 3 }, { flagged: 1 })).toBe("1 shot lists more actions than a clip can show or start from the wrong moment; 3 shots have something to look at in all.");
  });
});
