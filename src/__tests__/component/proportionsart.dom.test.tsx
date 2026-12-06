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
