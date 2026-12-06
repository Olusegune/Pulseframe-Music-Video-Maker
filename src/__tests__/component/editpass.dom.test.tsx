// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { EditPassSheet, numberLine } from "../../EditPassSheet";

const items = [
  { id: "001", group: "cuts", shots: ["S01-01", "S01-02"], what: "Move the cut between S01-01 and S01-02 from 2.12 s to 2.00 s", why: "It lands on the bar.", before: "2.12 s", after: "2.00 s" },
  { id: "002", group: "transitions", shots: ["S02-01"], what: "S02-01: white in (0.2 s)", why: "The music lifts here.", before: "cut", after: "white" },
  { id: "003", group: "colour", shots: [], what: "Match the colour of the shots to each other", why: "Takes differ.", before: "off", after: "on" },
];
const plan = { id: "abc1234567", style: "kinetic", label: "Kinetic", items, scenes: [1, 2], needs: [{ kind: "busy", title: "2 shots ask more than their time can show", shots: ["S01-05"], open: "pacing" }],
  numbers: { cuts_on_beat: { before: 38, after: 81 }, footage_left_out_s: { before: 4, after: 1 }, transition_kinds: { before: 0, after: 1 } } };
const calls = (action: string) => fake.called("edit_pass").filter((c) => c.args?.action === action);

beforeEach(() => {
  fake.reset();
  fake.on("edit_pass", (a) => (a?.action === "plan" ? plan : a?.action === "apply" ? { id: "abc1234567", applied: 2, skipped: [{ id: "003", why: "S02-01 is locked." }] } : a?.action === "undo" ? { id: "abc1234567", undone: true } : { styles: [] }));
});
afterEach(cleanup);

describe("Edit my film", () => {
  it("shows the plan with nothing changed, applies only what is ticked, and can undo", async () => {
    const user = userEvent.setup();
    const changed = vi.fn();
    render(<EditPassSheet dir="/p" style="kinetic" proposal="def4567890" onClose={() => {}} onChanged={changed} />);
    expect(await screen.findByText(/Move the cut between S01-01 and S01-02/)).toBeInTheDocument();
    expect(screen.getByText("Cuts on the beat: 38% to 81%")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Needs you" })).toHaveTextContent("2 shots ask more than their time can show");
    expect(calls("apply")).toHaveLength(0);                                               // looking changes nothing
    await user.click(screen.getByRole("checkbox", { name: /Match the colour/ }));
    await user.click(screen.getByRole("button", { name: "Apply 2 changes" }));
    await waitFor(() => expect(calls("apply")).toHaveLength(1));
    expect(calls("apply")[0].args).toMatchObject({ data: { id: "abc1234567", only: ["001", "002"], proposal: "def4567890" } });
    expect(await screen.findByText("Made 2 changes.")).toBeInTheDocument();
    expect(screen.getByText(/Skipped one: S02-01 is locked/)).toBeInTheDocument();
    expect(changed).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Undo all of it" }));
    expect(await screen.findByText("Put back as it was.")).toBeInTheDocument();
    expect(calls("undo")[0].args).toMatchObject({ data: { id: "abc1234567" } });
  });

  it("makes the plan again for another style and for one scene, and applies nothing with nothing ticked", async () => {
    const user = userEvent.setup();
    render(<EditPassSheet dir="/p" onClose={() => {}} />);
    await screen.findByText(/Move the cut/);
    await user.click(screen.getByRole("radio", { name: /Cinematic/ }));
    await waitFor(() => expect(calls("plan").slice(-1)[0]?.args).toMatchObject({ data: { style: "cinematic" } }));
    await user.selectOptions(await screen.findByRole("combobox"), "2");
    await waitFor(() => expect(calls("plan").slice(-1)[0]?.args).toMatchObject({ data: { style: "cinematic", scope: { scene: 2 } } }));
    for (const c of await screen.findAllByRole("checkbox")) await user.click(c);
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
  });

  it("says in words what would change", () => {
    expect(numberLine(plan.numbers)).toEqual(["Cuts on the beat: 38% to 81%", "Footage left out: 4 s to 1 s", "Kinds of transition: 0 to 1"]);
    expect(numberLine({ cuts_on_beat: { before: null, after: null }, footage_left_out_s: { before: 0, after: 0 }, transition_kinds: { before: 1, after: 1 } })).toEqual([]);
  });
});
