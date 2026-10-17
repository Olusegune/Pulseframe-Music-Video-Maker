import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { nudgeText } from "../LipSyncNote";
import { AUTO_MODEL, PREMIUM_MODEL } from "../api";

describe("lip-sync nudge wording", () => {
  it("says what each direction does", () => {
    expect(nudgeText(0)).toContain("No nudge");
    expect(nudgeText(0.2)).toBe("The film shows this take 0.2 s later, so a mouth that comes late arrives sooner.");
    expect(nudgeText(-0.3)).toBe("The first picture is held 0.3 s first, so a mouth that comes early arrives later.");
  });
});

describe("Simple Mode's models", () => {
  it("renders with Kling unless Seedance 2 is asked for", () => {
    expect(AUTO_MODEL.kie).toBe("kling-2.6/image-to-video");
    expect(AUTO_MODEL.fal).toContain("kling");
    expect(PREMIUM_MODEL.kie).toBe("bytedance/seedance-2");
    expect(PREMIUM_MODEL.fal).toContain("seedance-2.0");
  });
});
