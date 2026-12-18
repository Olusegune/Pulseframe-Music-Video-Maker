// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorBridge, checkLine } from "../../EditorBridge";
import { api } from "../../api";

vi.mock("@tauri-apps/plugin-opener", () => ({ revealItemInDir: vi.fn() }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const ok = { file: "Film - shots.otio", ok: true, clips: 2, media: 2, problems: [] };

describe("the open-format hand-off", () => {
  it("writes the timeline files and shows that each was read back", async () => {
    const run = vi.spyOn(api, "editorBridge").mockResolvedValue({ files: ["D:/p/exports/Film - shots.otio"], folder: "D:/p/exports", shot_clips: 2, cutaway_clips: 0, missing: ["S01-03"], notes: [], check: [ok] } as never);
    render(<EditorBridge dir="D:/p" film="D:/p/exports/film.mp4" stems={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Timeline files (OTIO)" }));
    expect(await screen.findByText(/Timeline files are ready/)).toBeTruthy();
    expect(screen.getByText(/read back, 2 clips, nothing missing/)).toBeTruthy();
    expect(screen.getByText(/1 shot\(s\) have no take yet/)).toBeTruthy();
    expect(run).toHaveBeenCalledWith("D:/p", "otio", { film: "D:/p/exports/film.mp4", stems: false });
  });

  it("says how much a portable package copies and copies nothing until that is clicked", async () => {
    const run = vi.spyOn(api, "editorBridge").mockImplementation(((_d: string, action: string) => Promise.resolve(action === "estimate"
      ? { files: 3, bytes: 412 * 1024 * 1024, free_bytes: 9e9, room: true, missing: [] }
      : { folder: "D:/p/exports/Film - editor package", files: 3, bytes: 412 * 1024 * 1024, timelines: ["a.otio"], missing: [], notes: [], check: ok })) as never);
    render(<EditorBridge dir="D:/p" film="D:/p/exports/film.mp4" stems />);
    fireEvent.click(screen.getByRole("button", { name: "Portable package…" }));
    expect(await screen.findByText(/copies 3 media files, 412 MB/)).toBeTruthy();
    expect(run.mock.calls.map((c) => c[1])).toEqual(["estimate"]);                       // nothing copied yet
    fireEvent.click(screen.getByRole("button", { name: "Copy 412 MB and make it" }));
    expect(await screen.findByText(/Portable package is ready/)).toBeTruthy();
    expect(run.mock.calls.map((c) => c[1])).toEqual(["estimate", "portable"]);
  });

  it("refuses to copy when the drive has no room, and lists what a check found", async () => {
    vi.spyOn(api, "editorBridge").mockResolvedValue({ files: 1, bytes: 5e10, free_bytes: 1e9, room: false, missing: [] } as never);
    render(<EditorBridge dir="D:/p" film="D:/p/exports/film.mp4" stems={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Portable package…" }));
    expect(await screen.findByText(/does not have room/)).toBeTruthy();
    expect((screen.getByRole("button", { name: /Copy .* and make it/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(checkLine({ file: "x.otio", ok: false, problems: ["a", "b"] })).toBe("x.otio: 2 problems");
  });

  it("is off until there is a film", () => {
    render(<EditorBridge dir="D:/p" film={undefined} stems={false} />);
    expect((screen.getByRole("button", { name: "Timeline files (OTIO)" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
