import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { discoverySummary, priceText } from "../NewModels";
import { BRAIN_COST } from "../Settings";

describe("New and cheap models wording", () => {
  it("says the price, or that it is shown before rendering", () => {
    expect(priceText({ price_usd: 0.31 })).toBe("about $0.31 per 5-second shot");
    expect(priceText({ price_usd: null })).toBe("price shown before you render");
  });
  it("summarises what was found", () => {
    expect(discoverySummary({ new: 0, cheap: 0, cloud: [] })).toContain("No Wan");
    expect(discoverySummary({ new: 2, cheap: 3, cloud: new Array(5).fill({}) })).toBe("5 budget, open-weight and flagship video models found: 2 new since the last look, 3 at or under the cheap line.");
    expect(discoverySummary({ new: 1, newer: 2, cheap: 0, cloud: new Array(3).fill({}) })).toContain("2 newer than the version PULSEFRAME uses");
  });
});

describe("AI brain prices", () => {
  it("calls local free, and warns about OpenAI and Gemini", () => {
    expect(BRAIN_COST.ollama.tag).toBe("Free");
    expect(BRAIN_COST.lmstudio.tag).toBe("Free");
    expect(BRAIN_COST.openrouter.tag).toBe("Low cost");
    expect(BRAIN_COST.openai.warn).toContain("most expensive");
    expect(BRAIN_COST.gemini.warn).toContain("expensive");
    expect(BRAIN_COST.ollama.warn).toBe("");
  });
});
