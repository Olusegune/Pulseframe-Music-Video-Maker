import { describe, expect, it } from "vitest";
import profilesRaw from "../../analysis/pulseframe_analysis/delivery_profiles.json?raw";
import { EXPORT_PRESETS } from "../exportPresets";
import { PLATFORMS, QUALITIES, SOUNDS, deliveryEstimate, platformPreset } from "../deliverProfiles";

const engine = JSON.parse(profilesRaw);

describe("delivery profiles", () => {
  it("are the same as the engine's file", () => {
    expect(QUALITIES.map((q) => q.id)).toEqual(Object.keys(engine.qualities));
    for (const q of QUALITIES) {
      const e = engine.qualities[q.id];
      expect([q.label, q.use, q.container, q.audio, q.bpp]).toEqual([e.label, e.use, e.container, e.audio, e.bpp]);
    }
    expect(SOUNDS.map((s) => [s.id, s.label, s.kbps, !!s.needsMov])).toEqual(Object.entries(engine.audio).map(([id, a]: [string, any]) => [id, a.label, a.kbps, a.needs === "mov"]));
    expect(PLATFORMS.map((p) => [p.id, p.label, p.preset, p.quality, p.note])).toEqual(Object.entries(engine.platforms).map(([id, p]: [string, any]) => [id, p.label, p.preset, p.quality, p.note]));
  });
  it("only name frames and sounds that exist", () => {
    const frames = new Set([...EXPORT_PRESETS.map((p) => p.id), "natural", "natural16"]);
    for (const p of PLATFORMS) { expect(frames.has(p.preset)).toBe(true); expect(QUALITIES.some((q) => q.id === p.quality)).toBe(true); }
    for (const q of QUALITIES) expect(SOUNDS.some((s) => s.id === q.audio)).toBe(true);
  });
  it("pick a platform's frame the way the engine does", () => {
    expect(platformPreset("natural", "ultrawide")).toBe("ultrawide");
    expect(platformPreset("natural16", "vertical")).toBe("youtube");
    expect(platformPreset("natural16", "cinema")).toBe("cinema");
    expect(platformPreset("vertical", "ultrawide")).toBe("vertical");
  });
  it("estimate like the engine (3 minutes of 1080p)", () => {
    const est = (q: any) => deliveryEstimate(1920, 1080, 180, q);
    expect(est("master").container).toBe("mov");
    expect(est("small").container).toBe("mp4");
    expect(deliveryEstimate(1920, 1080, 180, "small", "pcm24").container).toBe("mov");
    expect(est("master").low).toBeCloseTo(3411.1, 0);
    expect(est("small").high).toBeLessThan(est("medium").high);
  });
});
