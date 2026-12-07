// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const calls: [string, Record<string, unknown>][] = [];
const version = { v: 1, name: "a.shotbridge", video: "previs/S01-01/v1/video.mp4", missing: false, stills: [], added: 1, source: "package", camera: true, seconds: 2, shotSeconds: 2,
  width: 128, height: 72, fps: 24, frames: 48, warnings: [], cues: [], assignments: [] };
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(async () => "C:\\x\\a.shotbridge") }));
vi.mock("../api", () => ({
  errorText: (e: unknown) => String(e),
  api: {
    mediaUrl: (p: string) => p,
    previs: vi.fn(async (_d: string, action: string, data: Record<string, unknown>) => {
      calls.push([action, data]);
      if (action === "inspect") return { ...version, stills: 0, warnings: ["It runs 2.00 s; the shot is 3.00 s. Nothing is stretched."],
        assignments: [{ objectName: "SegeProxy", assetId: "x", role: "character", item: "r1" }], items: [{ id: "r1", kind: "character", name: "Sege" }] };
      if (action === "attach") return { shot: "S01-01", current: 1, versions: [version], olderTakes: 2, items: [] };
      if (data.shot === "S02-01") return { shot: "S02-01", current: 1, route: action === "route" ? data.route : "planning", versions: [{ ...version, cameraWords: "The camera pushes in." }], olderTakes: 0, items: [] };
      return { shot: "S01-01", current: null, versions: [], olderTakes: 0, items: [] };
    }),
  },
}));

import { Previs } from "../Previs";
import { videoTime } from "../PrevisRehearsal";

afterEach(() => { cleanup(); calls.length = 0; });

describe("rough animation", () => {
  it("places the picture on the song and has none outside it", () => {
    expect(videoTime(10, 11, 4)).toBeNull();
    expect(videoTime(11, 11, 4)).toBe(0);
    expect(videoTime(14.5, 11, 4)).toBe(3.5);
    expect(videoTime(15, 11, 4)).toBeNull();
  });

  it("shows what a file holds before attaching, and attaches only on Attach", async () => {
    render(<Previs dir="C:\p" shotId="S01-01" />);
    fireEvent.click(await screen.findByRole("button", { name: "Choose a package or video…", hidden: true }));
    expect(await screen.findByText(/Nothing is stretched/)).toBeTruthy();
    expect(calls.map((c) => c[0])).toEqual(["status", "inspect"]);
    fireEvent.change(screen.getByRole("combobox", { name: /SegeProxy/ }), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Attach" }));
    expect(await screen.findByText(/2 takes were made before this version/)).toBeTruthy();
    expect(calls[2]).toEqual(["attach", { shot: "S01-01", path: "C:\\x\\a.shotbridge", mapping: { SegeProxy: null } }]);
  });

  it("shows the camera move in words and chooses to send it that way", async () => {
    render(<Previs dir="C:\p" shotId="S02-01" />);
    expect(await screen.findByText(/Its camera in words: “The camera pushes in\.”/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /Describe its camera move/, hidden: true }));
    await screen.findByText(/will be told or sent/);
    expect(calls[calls.length - 1]).toEqual(["route", { shot: "S02-01", route: "words" }]);
  });

  it("Cancel attaches nothing", async () => {
    render(<Previs dir="C:\p" shotId="S01-01" />);
    fireEvent.click(await screen.findByRole("button", { name: "Choose a package or video…", hidden: true }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(calls.map((c) => c[0])).toEqual(["status", "inspect"]);
  });
});
