// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());

import { VoicesSheet } from "../../Voices";
import { IntegritySheet } from "../../Integrity";
import { DirectionSheet } from "../../Direction";
import { GoldenStrip } from "../../GoldenStrip";

beforeEach(() => { fake.reset(); localStorage.clear(); });
afterEach(cleanup);

const line = (index: number, text: string) => ({ index, section: "Intro", text, start: index * 5, end: index * 5 + 2, singers: [], mode: "" });

it("gives the ticked lines one performer, keeps duets possible, and saves only on Save", async () => {
  fake.on("singers", () => ({ lines: [line(0, "Yo."), line(1, "Before the stars")], cast: ["Neo", "Zuri"], modes: ["spoken"], tagged: 0, has_vocals: true, changed: 2 }));
  render(<VoicesSheet dir="/p" onClose={() => {}} />);
  await userEvent.click(await screen.findByLabelText("Tick every line shown"));
  await userEvent.selectOptions(screen.getByLabelText("Performer for the ticked lines"), "Neo");
  await userEvent.click(screen.getByRole("button", { name: /Assign selected/ }));
  const side = screen.getByRole("complementary", { name: "Selected line" });
  await userEvent.click(within(side).getByRole("button", { name: "Zuri" }));
  expect(screen.getByLabelText("Who voices line 1")).toHaveDisplayValue("Neo + Zuri");
  expect(fake.called("singers").map((c) => c.args?.action)).toEqual(["list"]);
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(fake.called("singers")[1].args).toMatchObject({ action: "set", data: { edits: [{ index: 0, singers: ["Neo", "Zuri"], mode: "" }, { index: 1, singers: ["Neo"], mode: "" }] } });
});

it("separates shots that need action from timing notes and shows the picked one", async () => {
  const row = (shot: string, issues: { kind: string; text: string }[]) => ({ shot, scene: "1", intended_s: 6, take_s: 10, used_s: 6, left_out_s: 4, held_s: null, model: "a/b", actions: 1, issues });
  fake.on("integrity", (a) => a?.action === "coverage" ? { shots: [], flagged: 0 }
    : { shots: [row("S01-01", [{ kind: "left", text: "4.0 s of the take is left out." }]), row("S01-02", [])], with_issues: 1, intended_s: 12 });
  const onShot = vi.fn();
  render(<IntegritySheet dir="/p" onClose={() => {}} onShot={onShot} />);
  expect(await screen.findByText("4.0 s of the take is left out.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /0 need action/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "S01-02" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /2 shots in all/ }));
  await userEvent.click(screen.getByRole("button", { name: "S01-02" }));
  await userEvent.click(screen.getByRole("button", { name: "Open the shot" }));
  expect(onShot).toHaveBeenCalledWith("S01-02");
});

it("shows one scene at a time and saves a chosen approach", async () => {
  const scene = (n: number, heading: string) => ({ scene: n, heading, start: 0, end: 5, mode: "restrained", auto_mode: "restrained", overridden: false, dominant: "joy", secondary: "", motivation: "", subtext: "",
    tension: 1, vulnerability: 2, energy: 3, dance: false, intensity: 1, why: [`Reason ${n}.`] });
  fake.on("direction", () => ({ project: { profile: "natural" }, scenes: [scene(1, "LIGHT"), scene(2, "STRETCH")] }));
  render(<DirectionSheet dir="/p" onClose={() => {}} />);
  expect(await screen.findByText("Reason 1.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /STRETCH/ }));
  expect(screen.getByText("Reason 2.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("radio", { name: /Full choreography/ }));
  expect(fake.called("direction")[1].args).toMatchObject({ action: "set", data: { scene: 2, mode: "full" } });
});

it("closes a note for this project and brings it back when what it says changes", async () => {
  const input = { hasSong: true, shots: [{ id: "a" }], keyframes: {}, videoReady: new Set<string>(), pending: 0, people: { total: 0, withPicture: 0 }, exported: false };
  const strip = (title: string, key = "/p") => <GoldenStrip input={input} spent={null} budget={null} onGo={() => {}} projectKey={key} look={{ title, more: 1 }} tip={{ text: "Say who sings.", label: "Open Voices" }} />;
  const view = render(strip("Heavy grain"));
  await userEvent.click(screen.getByRole("button", { name: "Close the look check note" }));
  await userEvent.click(screen.getByRole("button", { name: "Close the next step note" }));
  view.unmount();
  const again = render(strip("Heavy grain"));
  expect(screen.queryAllByRole("note")).toHaveLength(0);
  again.rerender(strip("Yellow cast"));
  expect(screen.getByText("Yellow cast")).toBeInTheDocument();
  again.rerender(strip("Heavy grain", "/other"));
  expect(screen.getAllByRole("note")).toHaveLength(2);
});
