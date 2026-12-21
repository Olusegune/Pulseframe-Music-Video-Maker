// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { ArtDirectionPicker, artImpactLine } from "../../ArtDirectionPicker";
import { fake } from "./backend";

const OPTS = {
  modes: [{ id: "live", name: "Live action or other" }, { id: "anime", name: "Anime" }, { id: "cartoon", name: "2D Cartoon" }, { id: "3d", name: "Stylized 3D" }],
  looks: { anime: [{ n: 0, name: "Classic Cel", words: "Clean contours" }, { n: 1, name: "Mecha", words: "Hard surface panel lines" }], cartoon: [{ n: 0, name: "Rubber Hose", words: "flexible curved limbs" }], "3d": [{ n: 0, name: "Stylized 3D", words: "Soft forms" }] },
};
let sent: { action: string; data: unknown }[] = [];
beforeEach(() => {
  localStorage.clear(); fake.reset(); sent = [];
  fake.on("stylebible", (args) => {
    const a = args as { action: string; data: unknown };
    sent.push({ action: a.action, data: a.data });
    if (a.action === "art_options") return OPTS;
    if (a.action === "art_get") return { mode: "live", look: null, words: "", name: "Live action or other" };
    return { mode: "anime", look: "Mecha", words: "Hard surface panel lines", name: "Anime", note: "", impact: { keyframes: 2, takes: 1 } };
  });
});
afterEach(cleanup);

describe("Art direction picker", () => {
  it("offers the four kinds and starts on the project's own choice", async () => {
    render(<ArtDirectionPicker dir="/p" />);
    expect(await screen.findByRole("radio", { name: /Anime/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Live action or other/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "Clear the choice" })).toBeDisabled();
  });
  it("sets nothing until the button is pressed, then says what stays as it is", async () => {
    const u = userEvent.setup();
    render(<ArtDirectionPicker dir="/p" />);
    await u.click(await screen.findByRole("radio", { name: /Anime/ }));
    await u.selectOptions(screen.getByRole("combobox"), "Mecha");
    expect(sent.some((s) => s.action === "art_set")).toBe(false);
    await u.click(screen.getByRole("button", { name: "Use this look" }));
    expect(sent.find((s) => s.action === "art_set")?.data).toEqual({ mode: "anime", look: "Mecha" });
    expect(await screen.findByText(/3 pictures or takes already made in another look stay exactly as they are/)).toBeInTheDocument();
  });
  it("words the leftovers plainly", () => {
    expect(artImpactLine({ keyframes: 0, takes: 0 })).toMatch(/Nothing has been made/);
    expect(artImpactLine({ keyframes: 1, takes: 0 })).toMatch(/1 picture or take already made/);
  });
  it("lets the mode cards wrap instead of squeezing, and has a sample picture for each drawn look", () => {
    expect(readFileSync("src/polish.css", "utf8")).toMatch(/\.fl-modes\s*\{[^}]*auto-fit/);
    for (const m of ["anime", "cartoon"]) expect(readFileSync(`public/animation/${m}.webp`, "utf8").length).toBeGreaterThan(1000);
  });
});
