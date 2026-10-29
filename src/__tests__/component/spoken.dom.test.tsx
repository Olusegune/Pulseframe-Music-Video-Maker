// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

const pick = vi.hoisted(() => vi.fn());
const askFn = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: pick }));
vi.mock("../../ask", () => ({ ask: askFn }));

import { SpokenLinesSheet, priceText, spokenSummary } from "../../SpokenLines";
import { SpokenLanes, lineSeconds, speakerHue, spokenRows } from "../../SpokenLanes";

const line = (over = {}) => ({ id: "a1", character: "Chloe", text: "I never said goodbye.", start: 5, emotion: null, onscreen: false, duck: true, state: "to voice", duration: null, end: null, ...over });
const read = (over = {}) => ({ lines: [line()], voices: { Chloe: { voice_id: "Calm_Woman", speed: 1, pitch: 0 } }, muted: [], speakers: ["Chloe", "Marcus", "Narrator"], duration: 20,
  presets: [{ id: "Calm_Woman", label: "Calm woman" }, { id: "Deep_Voice_Man", label: "Deep-voiced man" }], emotions: ["neutral", "happy", "sad"], eleven_models: [], eleven_key: false,
  to_make: 1, missing_voice: [], ...over });
const calls = (action: string) => fake.called("spoken").filter((c) => c.args?.action === action);
const open = (props = {}) => render(<SpokenLinesSheet dir="C:\\p\\Song" time={7.26} onClose={() => {}} onChanged={() => {}} {...props} />);

beforeEach(() => {
  fake.reset(); pick.mockReset(); askFn.mockReset(); askFn.mockResolvedValue(true);
  fake.on("spoken", (a) => (a?.action === "estimate" ? { lines: 1, characters: 21, usd: 0.003, basis: "MiniMax: $0.1 per 1,000 characters × 21 characters", model: "m" } : read()));
});
afterEach(cleanup);

describe("pure helpers", () => {
  it("say what is left to do", () => {
    expect(spokenSummary({ lines: [], to_make: 0, missing_voice: [] })).toMatch(/No spoken lines yet/);
    expect(spokenSummary({ lines: [line() as never], to_make: 1, missing_voice: ["Chloe"] })).toBe("Chloe needs a voice before their lines can be voiced.");
    expect(spokenSummary({ lines: [line() as never, line() as never], to_make: 2, missing_voice: [] })).toBe("2 lines are not voiced yet.");
    expect(spokenSummary({ lines: [line() as never], to_make: 0, missing_voice: [] })).toBe("All 1 line is voiced and on the soundtrack.");
  });
  it("say the price in dollars on fal and in credits on ElevenLabs", () => {
    expect(priceText({ usd: 0.12, basis: "" })).toBe("about $0.12 on fal");
    expect(priceText({ usd: 0, eleven_credits: 1200, eleven_characters: 1200, basis: "" })).toMatch(/1,200 ElevenLabs credits/);
    expect(priceText({ usd: null, basis: "" })).toBe("a price the voice service doesn't publish");
    expect(priceText({ usd: 0, basis: "" })).toBe("nothing");
  });
  it("give a speaker the same colour every time and a line a sensible length", () => {
    expect(speakerHue("Chloe")).toBe(speakerHue("Chloe"));
    expect(speakerHue("Chloe")).not.toBe(speakerHue("Marcus"));
    expect(lineSeconds({ start: 5, end: 7.5, text: "x" })).toBe(2.5);
    expect(lineSeconds({ start: 5, end: null, text: "one two three four five" })).toBe(2);
    expect(lineSeconds({ start: 5, end: null, text: "hi" })).toBe(1);
  });
  it("turn the lines into one row per speaker in order of first speaking, with who is muted", () => {
    const rows = spokenRows({ lines: [line({ id: "b", character: "Narrator", start: 12 }), line({ id: "a", start: 5 }), line({ id: "c", start: 9 })] as never, muted: ["Narrator"] });
    expect(rows.map((r) => [r.speaker, r.muted, r.lines.length])).toEqual([["Chloe", false, 2], ["Narrator", true, 1]]);
    expect(spokenRows(null)).toEqual([]);
  });
});

describe("the spoken lines sheet", () => {
  it("shows the lines with who says them, when, and what is left to do", async () => {
    open();
    expect(await screen.findByDisplayValue("I never said goodbye.")).toBeInTheDocument();
    expect(screen.getByLabelText("Line 1 starts at (seconds)")).toHaveValue(5);
    expect(screen.getByLabelText("Speaker of line 1")).toHaveValue("Chloe");
    expect(screen.getByText("Not voiced yet")).toBeInTheDocument();
    expect(screen.getByText(/1 line is not voiced yet/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/Voicing the rest: about \$0.00 on fal/)).toBeInTheDocument());
  });

  it("adds a line at the playhead, and saves the whole list with the muted speakers", async () => {
    open();
    await screen.findByDisplayValue("I never said goodbye.");
    await userEvent.click(screen.getByRole("button", { name: /\+ Add a line at 7.3 s/ }));
    await userEvent.selectOptions(screen.getByLabelText("Speaker of line 2"), "Narrator");
    await userEvent.type(screen.getByLabelText("Words of line 2"), "Years later.");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    const sent = calls("set_lines")[0].args?.data as { lines: { character: string; text: string; start: number }[]; muted: string[] };
    expect(sent.lines.map((l) => [l.character, l.text, l.start])).toEqual([["Chloe", "I never said goodbye.", 5], ["Narrator", "Years later.", 7.3]]);
    expect(sent.muted).toEqual([]);
  });

  it("asks the price before voicing and sends nothing if you say no", async () => {
    askFn.mockResolvedValue(false);
    open();
    await userEvent.click(await screen.findByRole("button", { name: /Voice 1 line/ }));
    await waitFor(() => expect(askFn).toHaveBeenCalled());
    expect(askFn.mock.calls[0][0]).toMatch(/Voice 1 line\?[\s\S]*about \$0.00 on fal/);
    expect(calls("generate")).toHaveLength(0);
  });

  it("voices with the price confirmed when you say yes", async () => {
    open();
    await userEvent.click(await screen.findByRole("button", { name: /Voice 1 line/ }));
    await waitFor(() => expect(calls("generate")).toHaveLength(1));
    expect(calls("generate")[0].args?.data).toEqual({ confirmed: true });
  });

  it("will not offer to voice a line whose speaker has no voice", async () => {
    fake.on("spoken", () => read({ voices: {}, missing_voice: ["Chloe"], lines: [line({ state: "no voice" })] }));
    open();
    expect(await screen.findByText("Chloe needs a voice before their lines can be voiced.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Voice 1 line/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Choose voices" })).toBeInTheDocument();
  });

  it("uses your own recording for a line and can go back to the generated voice", async () => {
    pick.mockResolvedValue("C:\\rec\\take.wav");
    fake.on("spoken", (a) => (a?.action === "set_lines" ? read() : a?.action === "set_recording" ? read({ lines: [line({ recording: "spoken/recordings/a1.wav", recording_name: "take.wav", state: "recorded" })] }) : read()));
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Use my recording…" }));
    await waitFor(() => expect(calls("set_recording")).toHaveLength(1));
    expect(calls("set_recording")[0].args?.data).toEqual({ line: "a1", file: "C:\\rec\\take.wav" });
    expect(await screen.findByRole("button", { name: "Use a generated voice" })).toBeInTheDocument();
  });

  it("shows engine refusals in plain words", async () => {
    fake.on("spoken", (a) => { if (a?.action === "set_lines") throw new Error("Line 1 (Chloe) has no words."); return read(); });
    open();
    await userEvent.clear(await screen.findByLabelText("Words of line 1"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("has no words");
  });

  it("marks a line as shown speaking and keeps the song-down choice", async () => {
    open();
    const box = await screen.findByRole("checkbox", { name: /shown speaking/ });
    await userEvent.click(box);
    await userEvent.click(screen.getByRole("checkbox", { name: /song down/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    const sent = calls("set_lines")[0].args?.data as { lines: { onscreen: boolean; duck: boolean }[] };
    expect(sent.lines[0]).toMatchObject({ onscreen: true, duck: false });
  });
});

describe("the spoken lanes on the timeline", () => {
  it("draws a row per speaker with a bar per line, dashed until voiced, and opens the sheet on a click", async () => {
    fake.on("spoken", () => read({ lines: [line({ state: "voiced", end: 6.5 }), line({ id: "b", character: "Narrator", text: "Years later.", start: 12, state: "to voice", onscreen: false })] }));
    const onOpen = vi.fn(), onSeek = vi.fn(), onCount = vi.fn();
    render(<SpokenLanes dir="C:\\p" pps={20} top={118} onCount={onCount} onOpen={onOpen} onSeek={onSeek} />);
    const region = await screen.findByLabelText("Spoken lines on the timeline");
    expect(within(region).getByRole("button", { name: "Chloe" })).toBeInTheDocument();
    const bars = within(region).getAllByRole("button").filter((b) => b.classList.contains("sp-bar"));
    expect(bars.map((b) => b.classList.contains("pending"))).toEqual([false, true]);
    expect(bars[0]).toHaveStyle({ left: "100px", width: "30px" });
    await userEvent.click(bars[0]);
    expect(onSeek).toHaveBeenCalledWith(5);
    expect(onOpen).toHaveBeenCalledWith("a1");
    expect(onCount).toHaveBeenLastCalledWith(2);
  });

  it("mutes a speaker from their name", async () => {
    render(<SpokenLanes dir="C:\\p" pps={20} top={0} onOpen={() => {}} onSeek={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Chloe" }));
    expect((calls("set_lines")[0].args?.data as { muted: string[] }).muted).toEqual(["Chloe"]);
  });

  it("draws nothing when nobody speaks", async () => {
    fake.on("spoken", () => read({ lines: [], to_make: 0 }));
    const { container } = render(<SpokenLanes dir="C:\\p" pps={20} top={0} onOpen={() => {}} onSeek={() => {}} />);
    await waitFor(() => expect(calls("read")).toHaveLength(1));
    expect(container).toBeEmptyDOMElement();
  });
});
