// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";

const info: { name: string; width: number; height: number; fps: number; frames: number; seconds: number; needs_conversion: boolean; audio: { rate: number; channels: number } | null; warnings: string[] } = { name: "film.mp4", width: 2560, height: 1080, fps: 24, frames: 480, seconds: 20, needs_conversion: false, audio: { rate: 48000, channels: 2 }, warnings: ["Titles stay in the picture."] };
const scan = { frames: 480, info, cuts: [{ frame: 96, kind: "cut", confidence: 1 }, { frame: 240, kind: "dissolve", confidence: 0.4 }] };
const importVideo = vi.fn(async () => scan);
const importVideoMake = vi.fn(async () => ({ dir: "P", built: { shots: 2, scenes: 1, frames: 480, converted: false }, proof: { ok: true, problems: [], covered_frames: 480, frames: 480 } }));
vi.mock("../../api", () => ({ api: { importVideo, importVideoMake, onEngine: async () => () => {} }, errorText: String }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: async () => "C:/v/film.mp4" }));
const { VideoImport } = await import("../../VideoImport");
afterEach(cleanup);

describe("Import a finished video", () => {
  it("shows the shots found, lets one cut be dropped, and makes the project from the rest", async () => {
    const onOpen = vi.fn();
    render(<VideoImport onClose={() => {}} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: "Choose a video…" }));
    expect(await screen.findByText("3 shots found")).toBeTruthy();
    expect(screen.getByText(/check this one/)).toBeTruthy();                    // the unsure dissolve is flagged
    fireEvent.click(screen.getByRole("checkbox", { name: "Keep the cut at 0:10.00" }));
    expect(screen.getByText("2 shots found")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Make the project" }));
    await waitFor(() => expect(importVideoMake).toHaveBeenCalledWith("C:/v/film.mp4", "film", [96], false));
    expect(await screen.findByText(/every one of the video's 480 frames/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open the project" }));
    expect(onOpen).toHaveBeenCalledWith("P");
  });
  it("adds a cut by hand and refuses one that is too close", async () => {
    render(<VideoImport onClose={() => {}} onOpen={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Choose a video…" }));
    await screen.findByText("3 shots found");
    const box = screen.getByLabelText(/Add a cut at/);
    fireEvent.change(box, { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "Add cut" }));
    expect(await screen.findByText("4 shots found")).toBeTruthy();
    fireEvent.change(box, { target: { value: "4.1" } });
    fireEvent.click(screen.getByRole("button", { name: "Add cut" }));
    expect(await screen.findByText(/too close/)).toBeTruthy();
  });
  it("cannot make a project from a video with no sound", async () => {
    importVideo.mockResolvedValueOnce({ ...scan, info: { ...info, audio: null } });
    render(<VideoImport onClose={() => {}} onOpen={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Choose a video…" }));
    await screen.findByText("3 shots found");
    expect((screen.getByRole("button", { name: "Make the project" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
