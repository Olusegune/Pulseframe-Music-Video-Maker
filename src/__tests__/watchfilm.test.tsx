// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { WatchFilmSheet, clock, priceWords } from "../WatchFilm";
import { api, type WatchPlan, type WatchResult } from "../api";
import src from "../WatchFilm.tsx?raw";

const PLAN: WatchPlan = { recipient: "Google Gemini", model: "gemini-2.5-flash", start: 0, end: 60, seconds: 60, usd: 0.02, code: "abc", total: 120, max_seconds: 120,
  sends: "A small preview of this part.", keeps: "Nothing is stored.", changes: "Nothing in your film." };
const RES: WatchResult = { summary: "Looks good.", at: "2026-12-06 12:00", findings: [
  { id: "w1", start: 8, end: 10, level: "fix", kind: "picture", kind_label: "Picture", title: "Hand is off", detail: "Six fingers.", shots: ["S01-02"] },
  { id: "w2", start: 20, end: 20, level: "note", kind: "story", kind_label: "Story", title: "Chorus is clear", detail: "", shots: [] }] };

beforeEach(() => {
  vi.spyOn(api, "watchLast").mockResolvedValue({ summary: "", findings: [], at: null });
  vi.spyOn(api, "watchPlan").mockResolvedValue(PLAN);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Watch my film", () => {
  it("says who gets what, for which part and at what price, and sends nothing until the main button is pressed", async () => {
    const run = vi.spyOn(api, "watchRun").mockResolvedValue(RES);
    render(<WatchFilmSheet dir="d" onClose={vi.fn()} onShot={vi.fn()} />);
    const btn = await screen.findByRole("button", { name: /Send and watch \(about \$0\.02\)/ });
    expect(screen.getByText(/Goes to:/).parentElement).toHaveTextContent("Google Gemini");
    expect(screen.getByText(/What changes:/).parentElement).toHaveTextContent("Nothing in your film");
    expect(run).not.toHaveBeenCalled();
    await userEvent.click(btn);
    expect(run).toHaveBeenCalledWith("d", 0, 60, "abc");                           // the code the sheet showed, for exactly that part
  });

  it("shows the notes worst first with the shots they are about, and a shot chip goes to the shot", async () => {
    vi.spyOn(api, "watchRun").mockResolvedValue(RES);
    const onShot = vi.fn(), onClose = vi.fn();
    render(<WatchFilmSheet dir="d" onClose={onClose} onShot={onShot} />);
    await userEvent.click(await screen.findByRole("button", { name: /Send and watch \(/ }));
    const fix = await screen.findByRole("region", { name: "Fix first" });
    expect(within(fix).getByText(/0:08–0:10/)).toBeInTheDocument();
    await userEvent.click(within(fix).getByRole("button", { name: "S01-02" }));
    expect(onShot).toHaveBeenCalledWith("S01-02");
    expect(screen.getByRole("region", { name: "For your information" })).toBeInTheDocument();
  });

  it("shows an error in words and keeps the button usable", async () => {
    vi.spyOn(api, "watchRun").mockRejectedValue(new Error("Add your Google Gemini key in Settings first. Nothing was sent."));
    render(<WatchFilmSheet dir="d" onClose={vi.fn()} onShot={vi.fn()} />);
    await userEvent.click(await screen.findByRole("button", { name: /Send and watch \(/ }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Nothing was sent"));
    expect(screen.getByRole("button", { name: /Send and watch/ })).toBeEnabled();
  });

  it("reads clocks and prices in words, and never writes the answer into the page as markup", () => {
    expect(clock(83.5)).toBe("1:24"); expect(clock(-3)).toBe("0:00");
    expect(priceWords(0.004)).toBe("under 1 cent"); expect(priceWords(0.034)).toBe("about $0.03");
    expect(src).not.toMatch(/innerHTML|dangerouslySetInnerHTML/);
  });
});

it("clears the old consent plan immediately when the selected part changes", async () => {
  const run = vi.spyOn(api, "watchRun").mockResolvedValue(RES);
  render(<WatchFilmSheet dir="d" onClose={vi.fn()} onShot={vi.fn()} />);
  await screen.findByRole("button", { name: /Send and watch \(/ });
  vi.mocked(api.watchPlan).mockImplementation(() => new Promise(() => {}));
  await userEvent.clear(screen.getByLabelText("To (seconds)"));
  await userEvent.type(screen.getByLabelText("To (seconds)"), "90");
  expect(screen.getByRole("button", { name: "Send and watch" })).toBeDisabled();
  expect(run).not.toHaveBeenCalled();
});
