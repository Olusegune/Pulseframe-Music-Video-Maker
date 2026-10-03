import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => `asset://${p}` }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

import { Dialog, defaults } from "../ask";
import { GoldenStrip } from "../GoldenStrip";
import { TOUR, Tour, tourSeen } from "../Tour";

const input = { hasSong: true, shots: [{ id: "a" }, { id: "b" }], keyframes: { a: "x" }, videoReady: new Set<string>(), pending: 1, people: { total: 2, withPicture: 2 }, exported: false };

describe("Golden Path strip markup", () => {
  const html = renderToStaticMarkup(<GoldenStrip input={input} spent={1.5} budget={20} onGo={() => {}} onTour={() => {}} />);
  it("shows every step, the current one, the paid marks and the spend", () => {
    for (const label of ["Song", "Plan", "References", "Keyframes", "Video", "Export"]) expect(html).toContain(`<b>${label}</b>`);
    expect(html).toContain('class="current"');
    expect((html.match(/class="g-paid"/g) ?? []).length).toBe(2);
    expect(html).toContain("$1.50 / $20");
    expect(html).toContain("Show the welcome tour");
  });
  it("shows no spend when the project has none to report", () => {
    expect(renderToStaticMarkup(<GoldenStrip input={input} spent={null} budget={null} onGo={() => {}} />)).not.toContain("g-spent");
  });
});

describe("in-app confirmation", () => {
  it("uses the first line as the title and the rest as paragraphs, with the OK word you give", () => {
    const html = renderToStaticMarkup(<Dialog message={"Make 3 pictures?\n\nCost: about $0.42.\nOn GPT Image."} ok="Make 3" danger={false} done={() => {}} />);
    expect(html).toContain("<h3>Make 3 pictures?</h3>");
    expect(html).toContain("Cost: about $0.42.");
    expect(html).toContain(">Make 3</button>");
    expect(html).toContain('role="alertdialog"');
    expect(html).not.toContain("danger");
  });
  it("is red and named for what it does when something is removed or replaced", () => {
    expect(defaults("Remove “Bell” from the library?")).toEqual({ ok: "Remove", danger: true });
    expect(defaults("Clear the Recent list?")).toEqual({ ok: "Clear", danger: true });
    expect(defaults("Replace the lyrics in the editor with this file?")).toEqual({ ok: "Replace", danger: true });
    expect(defaults("Go back to Tuesday?")).toEqual({ ok: "Go back", danger: false });
    expect(defaults("Make 4 pictures?")).toEqual({ ok: "Continue", danger: false });
  });
});

describe("welcome tour", () => {
  it("has four cards that start with the path and stay short", () => {
    expect(TOUR).toHaveLength(4);
    expect(TOUR[0].title).toMatch(/path/i);
    for (const t of TOUR) expect(t.text.length).toBeLessThan(260);
  });
  it("opens on the first card and can always be skipped", () => {
    const html = renderToStaticMarkup(<Tour onClose={() => {}} />);
    expect(html).toContain(TOUR[0].title);
    expect(html).toContain(">Skip</button>");
    expect(html).toContain(">Next</button>");
  });
  it("counts as seen when storage is unavailable, so it never nags", () => {
    expect(tourSeen()).toBe(true);
  });
});

import { updateText } from "../Updates";
describe("update messages", () => {
  const base = { current: "1.10.0", latest: null, url: "u", notes: "", published: null, prerelease: false };
  it("says what happened in plain words", () => {
    expect(updateText({ ...base, status: "update", latest: "1.11.0" })).toMatchObject({ tone: "new", text: expect.stringContaining("1.11.0 is available") });
    expect(updateText({ ...base, status: "up_to_date" })).toMatchObject({ tone: "ok", text: expect.stringContaining("latest version (1.10.0)") });
    expect(updateText({ ...base, status: "offline" }).text).toMatch(/internet connection/);
    expect(updateText({ ...base, status: "unavailable" }).text).toMatch(/releases page/);
  });
});
