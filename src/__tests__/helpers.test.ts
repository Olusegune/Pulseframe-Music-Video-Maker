import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => `asset://${p}` }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

import { errorText, fmtTime } from "../api";
import { STATUS } from "../Board";

describe("fmtTime", () => {
  it("formats minutes and hundredths", () => {
    expect(fmtTime(0)).toBe("0:00.00");
    expect(fmtTime(64.42)).toBe("1:04.42");
    expect(fmtTime(191.44)).toBe("3:11.44");
  });
});

describe("errorText", () => {
  it("passes engine strings through and unwraps errors", () => {
    expect(errorText("Add your fal.ai key in Settings first.")).toBe("Add your fal.ai key in Settings first.");
    expect(errorText(new Error("boom"))).toBe("boom");
    expect(errorText({})).toBe("Something went wrong.");
  });
});

describe("shot status labels", () => {
  it("covers every storyboard state the engine reports", () => {
    for (const s of ["planned", "queued", "generating", "ready", "failed", "needs_review", "locked"] as const) {
      expect(STATUS[s].label.length).toBeGreaterThan(0);
    }
  });
});

import { niceName } from "../Wizard";
describe("reference names from file names", () => {
  it("drops filler words and title-cases", () => {
    expect(niceName("C:/x/character_amara.png")).toBe("Amara");
    expect(niceName("young-sege_ref_v2.jpg")).toBe("Young Sege");
    expect(niceName("sets_and_props.png")).toBe("Sets And Props");
    expect(niceName("character.png")).toBe("character");
  });
});
