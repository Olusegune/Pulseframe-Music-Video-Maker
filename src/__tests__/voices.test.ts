import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { guessNote, voiceSummary } from "../Voices";

describe("Voices wording", () => {
  it("says what the audio suggests, and stays quiet when it agrees with the line", () => {
    expect(guessNote({ mode: "", guess: { mode: "spoken", steady: 0.4, sure: true } })).toBe("The audio sounds spoken.");
    expect(guessNote({ mode: "", guess: { mode: "spoken", steady: 0.66, sure: false } })).toBe("The audio sounds a little like spoken.");
    expect(guessNote({ mode: "spoken", guess: { mode: "spoken", steady: 0.4, sure: true } })).toBe("");
    expect(guessNote({ mode: "", guess: null })).toBe("");
  });
  it("counts the lines that name a voice", () => {
    expect(voiceSummary([])).toBe("The song has no lyrics yet.");
    expect(voiceSummary([{ singers: [], mode: "" }])).toContain("every line is taken to be the lead's");
    expect(voiceSummary([{ singers: ["Amara"], mode: "" }, { singers: [], mode: "spoken" }, { singers: [], mode: "" }])).toBe("2 of 3 lines say who voices them. The rest are taken to be the lead's.");
  });
});
