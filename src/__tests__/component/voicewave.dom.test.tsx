// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());

import { VoicesSheet } from "../../Voices";
import { LineWave } from "../../LineWave";

const line = (index: number, text: string, start: number | null = index * 5, end: number | null = index * 5 + 2) => ({ index, section: "Intro", text, start, end, singers: [], mode: "" });
const LIST = { lines: [line(0, "Yo."), line(1, "Before the stars"), line(2, "No timing", null, null)], cast: ["Neo"], modes: ["spoken"], tagged: 0, has_vocals: true };
const PEAKS = { source: "voice", audio: "stems/htdemucs/song/vocals.wav", bars: { "0": Array(40).fill(50), "1": Array(40).fill(90), "2": Array(40).fill(0) } };

let audio: { src: string; currentTime: number; play: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn>; listeners: Record<string, () => void> }[] = [];
beforeEach(() => {
  fake.reset(); audio = [];
  (globalThis as unknown as { Audio: unknown }).Audio = function (this: unknown, src: string) {
    const a = { src, currentTime: 0, listeners: {} as Record<string, () => void>, play: vi.fn(async () => undefined), pause: vi.fn(), addEventListener(n: string, f: () => void) { a.listeners[n] = f; } };
    audio.push(a); return a;
  };
});
afterEach(cleanup);

describe("Voices: hearing each line", () => {
  it("draws each line's shape and plays just that stretch of the voice, one line at a time", async () => {
    fake.on("singers", (a) => a?.action === "peaks" ? PEAKS : LIST);
    render(<VoicesSheet dir="/p" onClose={() => {}} />);
    const hear = await screen.findByRole("button", { name: "Hear line 1" });
    expect(screen.getAllByRole("img", { name: /Loudness of line/ })).toHaveLength(2);        // the line with no timing has no wave and no button
    expect(screen.queryByRole("button", { name: "Hear line 3" })).toBeNull();
    await userEvent.click(hear);
    expect(audio).toHaveLength(1);
    expect(audio[0].src).toContain("stems/htdemucs/song/vocals.wav");
    expect(audio[0].currentTime).toBe(0); expect(audio[0].play).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Stop line 1" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Hear line 2" }));              // the second stops the first
    expect(audio).toHaveLength(1); expect(audio[0].currentTime).toBe(5);
    expect(screen.getByRole("button", { name: "Stop line 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hear line 1" })).toBeInTheDocument();
  });

  it("stops by itself at the end of the line, and says where the sound is from", async () => {
    fake.on("singers", (a) => a?.action === "peaks" ? PEAKS : LIST);
    render(<VoicesSheet dir="/p" onClose={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Hear line 1" }));
    audio[0].currentTime = 2.2;
    audio[0].listeners.timeupdate();
    await waitFor(() => expect(screen.getByRole("button", { name: "Hear line 1" })).toBeInTheDocument());
    expect(audio[0].pause).toHaveBeenCalled();
    const side = screen.getByRole("complementary", { name: "Selected line" });
    expect(within(side).getByText("Only the singing voice, taken out of the song.")).toBeInTheDocument();
  });

  it("says it is the whole song when the voice has not been separated", async () => {
    fake.on("singers", (a) => a?.action === "peaks" ? { ...PEAKS, source: "song", audio: "song.wav" } : LIST);
    render(<VoicesSheet dir="/p" onClose={() => {}} />);
    expect(await screen.findByText(/The whole song: the voice has not been separated/)).toBeInTheDocument();
  });

  it("still works as before with no song file: no waves, no play buttons, the lines can still be named", async () => {
    fake.on("singers", (a) => { if (a?.action === "peaks") throw new Error("There is no song file to listen to yet."); return LIST; });
    render(<VoicesSheet dir="/p" onClose={() => {}} />);
    expect(await screen.findByLabelText("Who voices line 1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hear line/ })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("draws bars with a text alternative and shows how far a line has got", () => {
    const { container } = render(<LineWave bars={[10, 50, 100, 0]} progress={0.5} label="Loudness of line 9" />);
    expect(screen.getByRole("img", { name: "Loudness of line 9" })).toBeInTheDocument();
    expect(container.querySelectorAll("rect")).toHaveLength(4);
    expect(container.querySelectorAll("rect.lw-done")).toHaveLength(2);
  });
});
