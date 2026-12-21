// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { AnimationFeel, feelSummary } from "../../AnimationFeel";
import { ShotCycle } from "../../ShotCycle";
import { fake } from "./backend";

const BOUNCY = { cadence: 2, squash: 3, anticipation: 2, overshoot: 3, smear: 1, comic_pause: 1, face: 2 };
const OPTS = {
  levels: ["Off", "Light", "Clear", "Strong"],
  controls: ["squash", "anticipation", "overshoot", "smear", "comic_pause", "face"].map((id) => ({ id, name: id === "comic_pause" ? "Held poses on the beat" : id, words: [] })),
  personalities: { Bouncy: BOUNCY, Snappy: { ...BOUNCY, squash: 1 } },
  cadences: { "1": "on ones", "2": "on twos", "3": "on threes" },
  cycles: [{ name: "Strut", kind: "walk", words: "" }, { name: "Bounce", kind: "dance", words: "" }],
};
let sent: { action: string; data: unknown }[] = [];
let state: { feel: unknown; cycles: Record<string, string> };
beforeEach(() => {
  localStorage.clear(); fake.reset(); sent = []; state = { feel: null, cycles: {} };
  fake.on("stylebible", (args) => {
    const a = args as { action: string; data: { feel?: unknown; shot?: string; cycle?: string } };
    sent.push({ action: a.action, data: a.data });
    if (a.action === "feel_options") return OPTS;
    if (a.action === "feel_set") state = { ...state, feel: a.data.feel };
    if (a.action === "feel_cycle") state = { ...state, cycles: a.data.cycle ? { [a.data.shot as string]: a.data.cycle } : {} };
    return state;
  });
});
afterEach(cleanup);

describe("Animation feel", () => {
  it("starts off, and sets nothing until the button is pressed", async () => {
    const u = userEvent.setup();
    render(<AnimationFeel dir="/p" />);
    const pers = await screen.findByLabelText("Animation personality");
    expect(pers).toHaveValue("");
    expect(screen.getByRole("button", { name: "Turn off" })).toBeDisabled();
    await u.selectOptions(pers, "Bouncy");
    expect(sent.some((s) => s.action === "feel_set")).toBe(false);
    await u.click(screen.getByRole("button", { name: "Use this feel" }));
    expect(sent.find((s) => s.action === "feel_set")?.data).toEqual({ feel: { personality: "Bouncy", ...BOUNCY } });
    expect(await screen.findByRole("status")).toHaveTextContent("Saved. Bouncy, drawings on twos.");
  });
  it("changing one setting makes the feel Custom, and the other numbers stay", async () => {
    const u = userEvent.setup();
    render(<AnimationFeel dir="/p" />);
    await u.selectOptions(await screen.findByLabelText("Animation personality"), "Bouncy");
    await u.selectOptions(screen.getByLabelText("squash"), "0");
    expect(screen.getByLabelText("Animation personality")).toHaveValue("Custom");
    await u.click(screen.getByRole("button", { name: "Use this feel" }));
    expect((sent.find((s) => s.action === "feel_set")?.data as { feel: Record<string, unknown> }).feel).toMatchObject({ personality: "Custom", squash: 0, overshoot: 3 });
  });
  it("says what off and on mean in words", () => {
    expect(feelSummary(null)).toMatch(/Off/);
    expect(feelSummary({ personality: "Deadpan", cadence: 3 } as never)).toBe("Deadpan, drawings on threes.");
  });
});

describe("Shot cycle", () => {
  it("offers walks and dance loops, and saves the choice for this shot only", async () => {
    const u = userEvent.setup();
    render(<ShotCycle dir="/p" shot="S01-02" />);
    const sel = await screen.findByLabelText("Walk or dance loop");
    expect(sel).toHaveValue("");
    await u.selectOptions(sel, "Strut");
    expect(sent.find((s) => s.action === "feel_cycle")?.data).toEqual({ shot: "S01-02", cycle: "Strut" });
    expect(screen.getByLabelText("Walk or dance loop")).toHaveValue("Strut");
    expect(screen.getByText(/nothing is rendered or charged/i)).toBeInTheDocument();
  });
});
