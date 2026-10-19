import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { whoWrote } from "../FinalPrompt";

describe("the exact prompt", () => {
  it("says whose words they are", () => {
    expect(whoWrote({ edited: "" })).toContain("Written by PULSEFRAME");
    expect(whoWrote({ edited: "x" })).toContain("your own prompt");
  });
});
