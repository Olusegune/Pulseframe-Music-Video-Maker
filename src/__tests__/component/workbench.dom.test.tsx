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
import { WhatsNext } from "../../WhatsNext";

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
  expect(fake.called("singers").map((c) => c.args?.action).filter((a) => a !== "peaks")).toEqual(["list"]);          // hearing the lines asks for their shapes and changes nothing
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(fake.called("singers").find((c) => c.args?.action === "set")!.args).toMatchObject({ action: "set", data: { edits: [{ index: 0, singers: ["Neo", "Zuri"], mode: "" }, { index: 1, singers: ["Neo"], mode: "" }] } });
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

it("searches scenes, steps with the arrows and shows the song line and a scene picture", async () => {
  const scene = (n: number, heading: string) => ({ scene: n, heading, start: 0, end: 5, section: "Verse 1", mode: "restrained", auto_mode: "restrained", overridden: false, dominant: "joy", secondary: "", motivation: "", subtext: "",
    tension: 1, vulnerability: 2, energy: 3, dance: false, intensity: 1, why: [`Reason ${n}.`] });
  fake.on("direction", () => ({ project: { profile: "natural" }, song: { bpm: 92, moods: ["tender"] }, scenes: [scene(1, "LIGHT"), scene(2, "STRETCH")] }));
  const { container } = render(<DirectionSheet dir="/p" stills={{ 2: "keyframes/s2.png" }} onClose={() => {}} />);
  expect(await screen.findByText(/Song: 92 BPM/)).toHaveTextContent("Section: Verse 1");
  expect(container.querySelectorAll(".drx-thumb")).toHaveLength(2);
  expect(container.querySelectorAll(".drx-thumb.ill")).toHaveLength(1);   // the scene with no keyframe shows the approach picture, labelled illustrative
  await userEvent.click(screen.getByRole("button", { name: "Next scene" }));
  expect(screen.getByText("Reason 2.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Next scene" })).toBeDisabled();
  await userEvent.type(screen.getByRole("searchbox", { name: "Search scenes" }), "light");
  expect(screen.queryByRole("button", { name: /STRETCH/ })).not.toBeInTheDocument();
  expect(fake.called("direction").filter((c) => c.args?.action === "set")).toHaveLength(0);
});

it("shows one next thing at a time, closes it for this project, and brings it back when what it says changes", async () => {
  const next = (title: string, key = "/p") => <WhatsNext projectKey={key} look={{ title, more: 1 }} tip={{ text: "Say who sings.", label: "Open Voices" }} />;
  const view = render(next("Heavy grain"));
  expect(screen.getAllByRole("note")).toHaveLength(1);
  expect(screen.getByText("1 more after this")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Close the look check note" }));
  expect(screen.getByText(/Say who sings/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Close the next step note" }));
  view.unmount();
  const again = render(next("Heavy grain"));
  expect(screen.queryAllByRole("note")).toHaveLength(0);
  again.rerender(next("Yellow cast"));
  expect(screen.getByText("Yellow cast")).toBeInTheDocument();
  again.rerender(next("Heavy grain", "/other"));
  expect(screen.getByText("Heavy grain")).toBeInTheDocument();
});

it("tells the person first that their AI agent is waiting for an answer, and again when it suggests something new", async () => {
  const see = vi.fn();
  const next = (ids: string[]) => <WhatsNext projectKey="/w" waiting={{ ids, first: "Living room: Ada moves" }} onWaiting={see} look={{ title: "Heavy grain", more: 0 }} />;
  const view = render(next(["a"]));
  expect(screen.getByText("Living room: Ada moves")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "See it" }));
  expect(see).toHaveBeenCalledOnce();
  await userEvent.click(screen.getByRole("button", { name: "Close the agent suggestion note" }));
  expect(screen.getByText("Heavy grain")).toBeInTheDocument();
  view.rerender(next(["a", "b"]));
  expect(screen.getByText(/and 1 more/)).toBeInTheDocument();
});

it("moves through the five approaches with the arrow keys, saves each, and keeps only the latest answer on screen", async () => {
  const scene = (mode: string) => ({ scene: 1, heading: "LIGHT", start: 0, end: 5, mode, auto_mode: "restrained", overridden: mode !== "restrained", dominant: "joy", secondary: "", motivation: "", subtext: "",
    tension: 1, vulnerability: 2, energy: 3, dance: false, intensity: 1, why: ["Reason 1."] });
  fake.on("direction", (a) => ({ project: { profile: "natural" }, scenes: [scene(String((a?.data as { mode?: string } | undefined)?.mode ?? "restrained")) ] }));
  render(<DirectionSheet dir="/p" onClose={() => {}} />);
  const auto = await screen.findByRole("radio", { name: /Restrained/ });
  auto.focus();
  await userEvent.keyboard("{ArrowRight}");
  const sets = fake.called("direction").filter((c) => c.args?.action === "set");
  expect(sets[0].args).toMatchObject({ data: { scene: 1, mode: "expressive" } });
  expect(await screen.findByRole("radio", { name: /Expressive movement/ })).toHaveAttribute("aria-checked", "true");
  expect(screen.getByText(/\(your choice\)/)).toBeInTheDocument();
});
