// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());

import { InstrumentsSheet } from "../../Instruments";

const insert = (over = {}) => ({ state: "suggested", player: "Marcus", players: ["Marcus", "Tolu"], length: 2.5, prompt: "Extreme close-up of Marcus's hands playing the bass.", frame: null, ...over });
const row = (over = {}) => ({ shot: "S01-02", scene: 1, start: 8, end: 16, instrument: "bass", cue: "Show the bassist.", reason: "The bass is clearly playing here, and nobody in the shot is shown playing it.",
  applied: false, source: "heard", level: 0.9, insert: insert(), ...over });
const read = (over = {}) => ({ declared: [], to_confirm: [], heard: ["bass"], listened: true, shots: [row()], unnamed: [], name_candidates: ["saxophone", "trumpet"], skipped: [], ...over });

beforeEach(() => { fake.reset(); fake.on("instruments", (a) => (a?.action === "read" ? read() : read())); });
afterEach(cleanup);

const open = () => render(<InstrumentsSheet dir="C:\\p\\Song" onClose={() => {}} onChanged={() => {}} />);
const calls = (action: string) => fake.called("instruments").filter((c) => c.args?.action === action);

describe("the instruments sheet", () => {
  it("offers to listen to the song first, and listens when asked", async () => {
    fake.on("instruments", (a) => (a?.action === "listen" ? read({ listened: true }) : read({ listened: false, heard: [], shots: [] })));
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Listen to the song" }));
    await waitFor(() => expect(calls("listen").length).toBe(1));
    expect(await screen.findByText(/has listened to the song/)).toBeInTheDocument();
  });

  it("shows why a shot is recommended and suggests a close-up of the player's hands", async () => {
    open();
    expect(await screen.findByText(/clearly playing here/)).toBeInTheDocument();
    expect(screen.getByText(/heard in the song/)).toBeInTheDocument();
    expect(screen.getByText(/a 2.5 s close-up of/)).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /Who plays the bass in S01-02/ })).toHaveValue("Marcus");
  });

  it("adds the close-up with the chosen player, and says it makes nothing yet", async () => {
    open();
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: /Who plays the bass/ }), "Tolu");
    expect(screen.getByText(/Adding it only makes the frame/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add the close-up" }));
    expect(calls("insert_add")[0].args?.data).toEqual({ shot: "S01-02", instrument: "bass", player: "Tolu" });
  });

  it("lets you refuse, then undo", async () => {
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Not this one" }));
    expect(calls("insert_reject")[0].args?.data).toEqual({ shot: "S01-02", instrument: "bass" });
    fake.on("instruments", () => read({ shots: [row({ insert: insert({ state: "rejected" }) })] }));
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }));
    expect(calls("insert_undo").length).toBe(1);
  });

  it("shows an added close-up and can remove it", async () => {
    fake.on("instruments", () => read({ shots: [row({ insert: insert({ state: "added", frame: "S01-02c1" }) })] }));
    open();
    expect(await screen.findByText("S01-02c1")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove the close-up" }));
    expect(calls("insert_remove").length).toBe(1);
  });

  it("asks which instrument is playing when something else is, and declares the one you pick", async () => {
    fake.on("instruments", () => read({ shots: [], unnamed: [{ shot: "S04-01", start: 40, end: 46, level: 0.7 }], to_confirm: ["saxophone"] }));
    open();
    expect(await screen.findByText(/Which is it\?/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /\+ saxophone \(in your screenplay\)/ }));
    expect(calls("set")[0].args?.data).toEqual({ instruments: [{ name: "saxophone" }] });
  });

  it("with no cast it still offers a cutaway without naming anyone", async () => {
    fake.on("instruments", () => read({ shots: [row({ insert: insert({ player: null, players: [] }) })] }));
    open();
    expect(await screen.findByText(/the player's/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add the close-up" }));
    expect(calls("insert_add")[0].args?.data).toEqual({ shot: "S01-02", instrument: "bass" });
  });
});
