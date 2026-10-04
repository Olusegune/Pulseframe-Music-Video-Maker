import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => `asset://${p}` }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import type { Overlay } from "../api";
import { KeysEditor } from "../KeysEditor";
import icons from "../shapeIcons.json";

const layer = (over: Partial<Overlay> = {}): Overlay => ({ id: "ov_1", kind: "text", text: "Hello", source: "manual", start: 2, end: 8, x: 0.5, y: 0.5, size: 0.08, width: 0.5, color: "#ffffff",
  fade: 0.4, enabled: true, placed: true, reason: "", explicit: true, explicit_end: true, ...over });

describe("keyframe editor", () => {
  it("explains how to start when a layer has none, and only offers a keyframe while the playhead is inside the layer", () => {
    const inside = renderToStaticMarkup(<KeysEditor sel={layer()} time={4} save={() => {}} />);
    expect(inside).toContain("Keyframes");
    expect(inside).toContain("none");
    expect(inside).toContain("Move the playhead inside this layer");
    expect(inside).not.toMatch(/<button[^>]*disabled[^>]*>\+ Keyframe here/);
    const outside = renderToStaticMarkup(<KeysEditor sel={layer()} time={20} save={() => {}} />);
    expect(outside).toMatch(/<button[^>]*disabled[^>]*>\+ Keyframe here/);
  });
  it("lists each keyframe with its time, the five settings and how it gets to the next, and can clear them", () => {
    const keys = [{ t: 0, x: 0.2, y: 0.5, scale: 1, opacity: 1, ease: "linear" as const }, { t: 3, x: 0.8, rotation: 90 }];
    const html = renderToStaticMarkup(<KeysEditor sel={layer({ keys })} time={4} save={() => {}} />);
    expect((html.match(/class="ke-row"/g) ?? []).length).toBe(2);
    for (const word of ["At (s)", "X", "Y", "Scale", "Turn", "Opacity", "Then", "Smooth", "Steady", "Jump at the next key"]) expect(html).toContain(word);
    expect(html).toContain("2 of 12");
    expect(html).toContain(">Clear</button>");
    expect(html).toContain("follows these instead of its Movement");
  });
  it("stops offering keyframes at twelve", () => {
    const keys = Array.from({ length: 12 }, (_, i) => ({ t: i * 0.5, x: 0.5 }));
    expect(renderToStaticMarkup(<KeysEditor sel={layer({ keys })} time={3} save={() => {}} />)).toMatch(/<button[^>]*disabled[^>]*>\+ Keyframe here/);
  });
});

describe("icon set", () => {
  it("has twelve icons, each a few closed shapes inside the unit box", () => {
    const names = Object.keys(icons);
    expect(names).toHaveLength(12);
    for (const n of names) {
      const polys = (icons as Record<string, { label: string; polys: number[][][] }>)[n].polys;
      expect(polys.length).toBeGreaterThan(0);
      for (const p of polys) {
        expect(p.length).toBeGreaterThanOrEqual(3);
        for (const [x, y] of p) { expect(x).toBeGreaterThanOrEqual(-0.001); expect(x).toBeLessThanOrEqual(1.001); expect(y).toBeGreaterThanOrEqual(-0.001); expect(y).toBeLessThanOrEqual(1.001); }
      }
    }
  });
});
