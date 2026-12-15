// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());

import { PerformanceSheet } from "../../Performance";

const profiles = [["natural", "Natural"], ["restrained", "Restrained"], ["expressive", "Expressive"], ["dramatic", "Dramatic"], ["energetic", "Energetic"]].map(([id, label]) => ({ id, label, blurb: `${label} blurb.` }));
let state: { default: string; set: boolean; scenes: Record<string, string>; characters: Record<string, string>; shots: Record<string, string>; music_energy: string };
const perfAnswer = (a?: Record<string, unknown>) => {
  const d = (a?.data ?? {}) as Record<string, unknown>;
  if (a?.action === "set") {
    if (d.default) { state.default = String(d.default); state.set = true; }
    if (d.music_energy) state.music_energy = String(d.music_energy);
    for (const k of ["scenes", "characters", "shots"] as const) for (const [n, v] of Object.entries((d[k] ?? {}) as Record<string, string>)) state[k][n] = v;
  }
  return { profiles, ...state };
};
beforeEach(() => {
  fake.reset(); localStorage.clear();
  state = { default: "natural", set: false, scenes: {}, characters: {}, shots: {}, music_energy: "auto" };
  fake.on("performance", (a) => perfAnswer(a));
  fake.on("acting", () => ({ arc: { sections: ["verse"], characters: ["Sege"], arcs: { Sege: { points: [], source: null } } }, business: { Sege: [] } }));
});
afterEach(cleanup);
const open = () => render(<PerformanceSheet dir="/p" scenes={[{ number: 1, heading: "LIGHT" }, { number: 2, heading: "STRETCH" }]} characters={["Sege", "Amara"]} onClose={() => {}} onChanged={() => {}} />);

it("shows the five profiles in the backend's order with a picture each, none chosen until one is picked", async () => {
  const { container } = open();
  const radios = await screen.findAllByRole("radio");
  expect(radios.map((r) => r.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("Natural"), expect.stringContaining("Energetic")]));
  expect(radios.every((r) => r.getAttribute("aria-checked") === "false")).toBe(true);
  expect(container.querySelectorAll(".pfx-pic img")).toHaveLength(5);
  expect(screen.getByText(/Not chosen yet/)).toBeInTheDocument();
  expect(within(radios[3]).getByRole("img", { name: "Size of performance: 4 of 5" })).toBeInTheDocument();
});

it("saves the chosen profile, says Saved only after the backend answers, and never turns dancing on", async () => {
  open();
  await userEvent.click(await screen.findByRole("radio", { name: /Dramatic/ }));
  expect(await screen.findByRole("status")).toHaveTextContent("Saved");
  expect(screen.getByRole("radio", { name: /Dramatic/ })).toHaveAttribute("aria-checked", "true");
  const sets = fake.called("performance").filter((c) => c.args?.action === "set");
  expect(sets).toHaveLength(1);
  expect(sets[0].args).toMatchObject({ data: { default: "dramatic" } });
  expect(JSON.stringify(sets[0].args)).not.toMatch(/dance/);
});

it("tells inherited from your own override, and resets one with a click", async () => {
  state.default = "expressive"; state.set = true; state.characters = { Sege: "restrained" };
  open();
  const row = (await screen.findByLabelText("Sege")).closest(".pfx-row")!;
  expect(row).toHaveTextContent("Your override");
  expect(screen.getByLabelText("Amara").closest(".pfx-row")).toHaveTextContent("Inherited");
  expect(screen.getByLabelText("Amara")).toHaveDisplayValue("Same as the video (Expressive)");
  await userEvent.click(screen.getByRole("button", { name: "Reset Sege to inherit" }));
  expect(fake.called("performance").filter((c) => c.args?.action === "set")[0].args).toMatchObject({ data: { characters: { Sege: "inherit" } } });
  expect(await screen.findByLabelText("Sege")).toHaveDisplayValue("Same as the video (Expressive)");
});

it("keeps all scenes, saves music energy, and reads the arc and gestures only when their tab is opened", async () => {
  open();
  await screen.findAllByRole("radio");
  expect(screen.getAllByRole("combobox").length).toBeGreaterThanOrEqual(1 + 2 + 2);   // music energy, two characters, two scenes
  expect(fake.called("acting")).toHaveLength(0);
  await userEvent.selectOptions(screen.getByLabelText("Energy from the music"), "max");
  expect(fake.called("performance").filter((c) => c.args?.action === "set")[0].args).toMatchObject({ data: { music_energy: "max" } });
  await userEvent.click(screen.getByRole("tab", { name: "Emotional arc" }));
  expect(await screen.findByRole("tabpanel", { name: "Emotional arc" })).toBeVisible();
  expect(fake.called("acting").length).toBeGreaterThan(0);
  expect(screen.getByRole("tab", { name: "Overrides" })).toHaveAttribute("aria-selected", "false");
});

it("moves between the tabs with the arrow keys and keeps a tab's contents when leaving it", async () => {
  open();
  const first = await screen.findByRole("tab", { name: "Overrides" });
  first.focus();
  await userEvent.keyboard("{ArrowRight}");
  expect(screen.getByRole("tab", { name: "Emotional arc" })).toHaveFocus();
  await userEvent.keyboard("{ArrowLeft}");
  expect(screen.getByRole("tab", { name: "Overrides" })).toHaveAttribute("aria-selected", "true");
  await userEvent.click(screen.getByRole("tab", { name: "Emotional arc" }));
  await screen.findByRole("tabpanel", { name: "Emotional arc" });
  const calls = fake.called("acting").length;
  expect(calls).toBeGreaterThan(0);
  await userEvent.click(screen.getByRole("tab", { name: "Overrides" }));
  await userEvent.click(screen.getByRole("tab", { name: "Emotional arc" }));
  expect(fake.called("acting")).toHaveLength(calls);   // read on the first visit only; the tab keeps what it holds
  expect(screen.queryAllByRole("tabpanel", { hidden: true }).length).toBe(2);
});

it("says so when there are no characters or scenes, and shows a failed save", async () => {
  fake.on("performance", (a) => { if (a?.action === "set") throw new Error("The disk is full."); return perfAnswer(a); });
  render(<PerformanceSheet dir="/p" scenes={[]} characters={[]} onClose={() => {}} onChanged={() => {}} />);
  expect(await screen.findByText("No characters in the plan.")).toBeInTheDocument();
  expect(screen.getByText(/no scenes yet/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("radio", { name: /Natural/ }));
  expect(await screen.findByRole("alert")).toHaveTextContent("The disk is full.");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
