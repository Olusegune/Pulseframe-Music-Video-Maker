import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { ComposeTab, MODES, motionStep, secs } from "../Compose";

describe("the three ways to make a shot", () => {
  it("are start to end, references and motion, each said in plain words", () => {
    expect(MODES.map((m) => m.id)).toEqual(["frames", "refs", "motion"]);
    expect(MODES.every((m) => m.label && m.blurb.length > 40)).toBe(true);
    expect(MODES[0].label).toBe("Start → End");
    expect(MODES[2].blurb).toContain("video of a movement");
  });
});

describe("what a motion take needs", () => {
  it("asks for the video, then the character, then it is ready", () => {
    expect(motionStep({ video: null, image: null })).toMatchObject({ step: "video" });
    expect(motionStep({ video: null, image: "a.png" }).text).toContain("3 to 30 seconds");
    expect(motionStep({ video: "v.mp4", image: null })).toMatchObject({ step: "image" });
    expect(motionStep({ video: "v.mp4", image: "a.png" }).step).toBe("ready");
  });
  it("writes lengths the way the screen does", () => {
    expect(secs(6)).toBe("6 s");
    expect(secs(6.04)).toBe("6 s");
    expect(secs(2.55)).toBe("2.6 s");
    expect(secs(null)).toBe("");
  });
});

describe("the tab", () => {
  it("opens on Start → End with the three ways to switch, and says what each is for", () => {
    const html = renderToStaticMarkup(<ComposeTab dir="d" shot="S01-01" keys={{ openai: false, fal: false, kie: true, google: false } as never} />);
    expect(html).toContain('role="tablist"');
    for (const m of MODES) expect(html).toContain(m.label);
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("Two pictures");
  });
});

import { clipLine } from "../Compose";

describe("how a saved motion is described", () => {
  it("is its length and its size, whichever are known", () => {
    expect(clipLine({ seconds: 12.4, width: 1080, height: 1920 })).toBe("12.4 s · 1080×1920");
    expect(clipLine({ seconds: 8, width: null, height: null })).toBe("8 s");
    expect(clipLine({ seconds: null, width: 1280, height: 720 })).toBe("1280×720");
    expect(clipLine({ seconds: null, width: null, height: null })).toBe("");
  });
});
