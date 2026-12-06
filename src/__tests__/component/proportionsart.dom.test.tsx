// @vitest-environment jsdom
import { afterEach } from "vitest";
import { cleanup, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RefItem } from "../../api";
import { ProportionsTab } from "../../ProportionsTab";

const item = { id: "c1", kind: "character", name: "Ada", files: [] } as unknown as RefItem;

describe("the Proportions tab's illustration", () => {
  it("leads, follows the control that was moved, says it is not drawn from the numbers, and the diagram is one tab away", async () => {
    render(<ProportionsTab item={item} onSave={vi.fn(async () => true)} />);
    expect(screen.getByRole("img", { name: "Illustration: Proportions." })).toHaveAttribute("src", "/art/prop/512/proportions.png");
    expect(screen.getByText(/not drawn from your numbers/)).toBeInTheDocument();
    const slider = screen.getByRole("slider", { name: /leg length/i }) as HTMLInputElement;
    fireEvent.change(slider, { target: { value: String(Number(slider.value) + Number(slider.step || 1)) } });
    expect(screen.getByRole("img", { name: "Illustration: Leg length." })).toHaveAttribute("src", "/art/prop/512/elongated-legs.png");
    await userEvent.click(screen.getByRole("tab", { name: "Diagram" }));
    expect(screen.getByRole("img", { name: "Diagram of the target proportions" })).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /^Illustration/ })).toBeNull();
  });

  it("puts a small picture beside the controls that have one, as decoration only (no text of its own)", () => {
    const { container } = render(<ProportionsTab item={item} onSave={vi.fn(async () => true)} />);
    const icons = [...container.querySelectorAll("img.shp-icon")];
    expect(icons.length).toBeGreaterThanOrEqual(5);
    for (const i of icons) expect(i.getAttribute("alt")).toBe("");
  });
});

afterEach(cleanup);

describe("the character types", () => {
  it("are eight cards with the supplied pictures, decoration only, that turn their traits on and off as a draft", async () => {
    const { container } = render(<ProportionsTab item={item} onSave={vi.fn(async () => true)} />);
    const group = screen.getByRole("group", { name: "Character types" });
    const cards = [...group.querySelectorAll("button")];
    expect(cards).toHaveLength(8);
    for (const c of cards) { expect(c.querySelector("img")?.getAttribute("alt")).toBe(""); expect(c).toHaveAttribute("aria-pressed", "false"); }
    const brute = screen.getByRole("button", { name: "Brute" });
    expect(brute.querySelector("img")).toHaveAttribute("src", "/art/sculpt/pf-proportion-brute.png");
    expect(screen.getByRole("button", { name: "Save proportions" })).toBeDisabled();
    await userEvent.click(brute);
    expect(brute).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Save proportions" })).toBeEnabled();                    // a draft: nothing is saved until Save
    expect(container.querySelector(".shp-words")?.textContent).not.toMatch(/^None/);
    await userEvent.click(brute);
    expect(brute).toHaveAttribute("aria-pressed", "false");
    expect(container.querySelector(".shp-words")?.textContent).toMatch(/^None/);                         // taking it off again leaves the shape as it was
  });

  it("show the starting point's own picture when there is one, and the shared presets icon when there is not", async () => {
    const { container } = render(<ProportionsTab item={item} onSave={vi.fn(async () => true)} />);
    const row = () => container.querySelector(".shp-row .shp-icon")!.getAttribute("src");
    expect(row()).toBe("/art/prop/128/proportion-presets.png");                                       // Natural: no picture supplied
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Starting point" }), "compact");
    expect(row()).toBe("/art/sculpt/pf-proportion-stocky.png");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Starting point" }), "angular");
    expect(row()).toBe("/art/prop/128/proportion-presets.png");                                       // nothing borrowed from a different idea
  });

  it("show a picture beside the whole-body shape traits that have one", async () => {
    const { container } = render(<ProportionsTab item={item} onSave={vi.fn(async () => true)} />);
    await userEvent.click(screen.getByText("Shape traits"));
    const imgs = [...container.querySelectorAll("img.shp-icon-big")];
    expect(imgs).toHaveLength(7);
    for (const i of imgs) expect(i.getAttribute("src")).toMatch(/^\/art\/sculpt\/pf-proportion-/);
  });
});
