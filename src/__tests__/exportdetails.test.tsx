import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import exportSource from "../../analysis/pulseframe_analysis/export.py?raw";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ revealItemInDir: vi.fn(), openUrl: vi.fn() }));

import { EXPORT_FPS, EXPORT_PRESETS, cleanFileName, estimateSizeMB, exportFileName, sizeText } from "../exportPresets";
import { OutputDetails } from "../Export";

describe("export output details", () => {
  it("uses the frame rate the engine uses", () => {
    expect(exportSource).toMatch(new RegExp(String.raw`^FPS\s*=\s*${EXPORT_FPS}\b`, "m"));
  });

  it("names the file the way the engine does: title, the first word of the format, the moment, (draft)", () => {
    expect(exportSource).toContain(`f"{title} - {preset_label.split(' ')[0]} - {stamp}{status}"`);
    expect(exportFileName("Exit Plan", "YouTube", false)).toBe("Exit Plan - YouTube - date time.mp4");
    expect(exportFileName("Exit Plan", "TikTok / Reels", true)).toBe("Exit Plan - TikTok - date time (draft).mp4");
    expect(exportFileName("Feed portrait", "Feed portrait", false)).toBe("Feed portrait - Feed - date time.mp4");
  });

  it("cleans the title like the engine (letters, digits, space, dash, underscore) and has a fallback", () => {
    expect(exportFileName("Exit/Plan: the “remix”?", "Cinema", false)).toBe("ExitPlan the remix - Cinema - date time.mp4");
    expect(exportFileName("Été 2026", "Square", false)).toContain("Été 2026");
    expect(exportFileName("???", "Square", false)).toBe("PULSEFRAME - Square - date time.mp4");
    expect(exportFileName(undefined, "Square", false)).toBe("PULSEFRAME - Square - date time.mp4");
  });

  it("guesses a size that grows with the picture and the length, and is a range", () => {
    const hd = estimateSizeMB(1920, 1080, 191);
    expect(hd.low).toBeGreaterThan(50); expect(hd.high).toBeLessThan(250); expect(hd.high).toBeGreaterThan(hd.low * 2);
    expect(estimateSizeMB(3840, 2160, 191).low).toBeGreaterThan(hd.high * 0.9);
    expect(estimateSizeMB(1920, 1080, 382).low).toBeCloseTo(hd.low * 2, 0);
    expect(estimateSizeMB(1920, 1080, 0).low).toBe(0);
  });

  it("says the size in words that do not claim to be exact", () => {
    expect(sizeText({ low: 71, high: 178 })).toBe("about 71 MB to 180 MB");
    expect(sizeText({ low: 7.2, high: 7.4 })).toBe("about 7 MB");
    expect(sizeText({ low: 900, high: 2400 })).toBe("about 900 MB to 2.4 GB");
  });

  it("every format says what it is for, and the custom size is described too", () => {
    for (const p of EXPORT_PRESETS) expect(p.use, p.id).toMatch(/^Best for /);
  });

  it("shows where, what, how long and how big before the export is made", () => {
    const html = renderToStaticMarkup(<OutputDetails dir={"C:\\Users\\you\\PULSEFRAME\\Exit Plan.pulseframe"} title="Exit Plan" duration={191.44} draft={true}
      preset={{ label: "YouTube", w: 1920, h: 1080 }} size={null} />);
    expect(html).toContain("C:\\Users\\you\\PULSEFRAME\\Exit Plan.pulseframe\\exports");
    expect(html).toContain("Exit Plan - YouTube - date time (draft).mp4");
    expect(html).toContain("3:11");
    expect(html).toContain("1920×1080");
    expect(html).toMatch(/about \d+ MB to \d+ MB/);
    expect(html).toContain("Show folder");
  });

  it("asks for a valid size when the custom size is not one, and does not guess", () => {
    const html = renderToStaticMarkup(<OutputDetails dir="/p/x.pulseframe" title="X" duration={60} draft={false} preset={null} size={null} />);
    expect(html).toContain("/p/x.pulseframe/exports");
    expect(html).toContain("Choose a valid size above");
  });
});

describe("choosing the folder and the file name", () => {
  // the same cases as analysis/tests/test_export_output.py: the screen says what the engine will do
  const cases: [string, string][] = [
    ["My film", "My film"], ["My film.mp4", "My film"], ["MY FILM.MP4", "MY FILM"], ["Été 2026 (v2)", "Été 2026 (v2)"], ["  spaced  ", "spaced"],
    ["a/b\\c", "abc"], ["..\\..\\evil", "evil"], ["../../etc/passwd", "etcpasswd"], ["film:?*<>|\"x", "filmx"], ["...", ""], ["???", ""], ["", ""],
    ["CON", "CON_"], ["nul", "nul_"], ["COM1.mp4", "COM1_"], ["trailing dot.", "trailing dot"],
  ];
  it.each(cases)("cleans %j to %j like the engine", (typed, clean) => { expect(cleanFileName(typed)).toBe(clean); });
  it("keeps a name to 120 characters", () => { expect(cleanFileName("x".repeat(500))).toHaveLength(120); });

  it("the engine takes --folder and --name", () => {
    expect(exportSource).toContain('"--folder"');
    expect(exportSource).toContain('"--name"');
    expect(exportSource).toContain("def safe_name(");
    expect(exportSource).toContain('_RESERVED = {"CON", "PRN", "AUX", "NUL"');
  });

  it("offers Choose and a name box, and says what the name becomes", () => {
    const base = { dir: "/p/x.pulseframe", title: "X", duration: 60, draft: false, preset: { label: "YouTube", w: 1920, h: 1080 }, size: null };
    const empty = renderToStaticMarkup(<OutputDetails {...base} onFolder={() => {}} onName={() => {}} />);
    expect(empty).toContain("Choose…");
    expect(empty).toContain('id="export-name"');
    expect(empty).toContain("Usually: X - YouTube - date time.mp4");
    expect(empty).not.toContain("Use the project&#x27;s folder");
    const chosen = renderToStaticMarkup(<OutputDetails {...base} folder="/home/me/Videos" name="Final: cut?" onFolder={() => {}} onName={() => {}} />);
    expect(chosen).toContain("/home/me/Videos");
    expect(chosen).toContain("Use the project&#x27;s folder");
    expect(chosen).toContain("Saved as Final cut.mp4");
    expect(chosen).toContain("nothing is replaced");
    expect(renderToStaticMarkup(<OutputDetails {...base} name="???" onName={() => {}} />)).toContain("Nothing usable here");
  });
});