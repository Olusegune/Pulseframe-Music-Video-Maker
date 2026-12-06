// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { ShapeTraits, matches, pendingCount, replaces } from "../../ShapeTraits";
import * as P from "../../proportions/proportions";
import * as S from "../../proportions/shapePresets";

afterEach(cleanup);
const saved = P.createProfile("c1");

function Host({ start = saved, onChange }: { start?: P.ProportionProfile; onChange?: (p: P.ProportionProfile) => void }) {
  const [p, setP] = useState(start);
  return <ShapeTraits p={p} saved={saved} change={(n) => { setP(n); onChange?.(n); }} onReset={() => setP(saved)} />;
}

describe("Shape traits", () => {
  it("has three groups as real tabs with arrow keys, and shows all 12, 16 and 16 pictures", async () => {
    render(<Host />);
    const tabs = screen.getByRole("tablist", { name: "Shape trait groups" });
    expect(within(tabs).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Whole body", "Body parts", "Face & features"]);
    expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(12);
    const t1 = within(tabs).getByRole("tab", { name: /Whole body/ });
    t1.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(within(tabs).getByRole("tab", { name: /Body parts/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(16);
    await userEvent.click(within(tabs).getByRole("tab", { name: /Face/ }));
    expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(16);
  });

  it("opening, switching and searching change no value", async () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);
    await userEvent.click(screen.getByRole("tab", { name: /Body parts/ }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Find a shape trait" }), "eyes");
    await userEvent.clear(screen.getByRole("searchbox", { name: "Find a shape trait" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("search spans every group, says which group each is from, and an empty result changes nothing", async () => {
    render(<Host />);
    await userEvent.type(screen.getByRole("searchbox", { name: "Find a shape trait" }), "eyes");
    const grid = screen.getByRole("group", { name: "Search results" });
    expect(within(grid).getAllByRole("button").length).toBe(S.shapePresets.filter((t) => matches(t, "eyes")).length);
    expect(within(grid).getAllByText(/Face and features/).length).toBeGreaterThan(0);
    await userEvent.clear(screen.getByRole("searchbox", { name: "Find a shape trait" }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Find a shape trait" }), "zzzz");
    expect(screen.getByText(/No shape trait matches/)).toBeInTheDocument();
  });

  it("pressing a picture switches the trait on at the chosen strength, and a hidden choice survives a search", async () => {
    render(<Host />);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Strength for traits you switch on" }), "3");
    await userEvent.click(screen.getByRole("button", { name: /^Giant, off/ }));
    expect(screen.getByRole("combobox", { name: "Giant strength" })).toHaveValue("3");
    expect(screen.getByRole("button", { name: /^Giant, on, Extreme/ })).toHaveAttribute("aria-pressed", "true");
    await userEvent.type(screen.getByRole("searchbox", { name: "Find a shape trait" }), "ears");
    await userEvent.clear(screen.getByRole("searchbox", { name: "Find a shape trait" }));
    expect(screen.getByRole("combobox", { name: "Giant strength in the summary" })).toHaveValue("3");
    expect(screen.getByText("Active traits (1)")).toBeInTheDocument();
  });

  it("a trait that pulls against one that is on replaces it and says so in words", async () => {
    render(<Host />);
    await userEvent.click(screen.getByRole("tab", { name: /Body parts/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Long legs, off/ }));
    expect(screen.getByText("Replaces Long legs")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Short legs, off/ }));
    expect(screen.getByRole("status")).toHaveTextContent("Short legs replaced Long legs");
    expect(screen.getByText("Active traits (1)")).toBeInTheDocument();
  });

  it("counts pending changes, resets to saved, and turning all off is a draft that reset undoes", async () => {
    render(<Host />);
    expect(screen.queryByText(/pending/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /^Chibi, off/ }));
    await userEvent.click(screen.getByRole("tab", { name: /Body parts/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Long arms, off/ }));
    expect(screen.getByText("2 pending")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Turn all off" }));
    expect(screen.getByText("Active traits (0)")).toBeInTheDocument();
    expect(screen.queryByText(/pending/)).toBeNull();                               // back to what was saved
    await userEvent.click(screen.getByRole("tab", { name: /Whole body/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Chibi, off/ }));
    await userEvent.click(screen.getByRole("button", { name: "Reset to saved" }));
    expect(screen.getByText("Active traits (0)")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Chibi strength" }), { target: { value: "2" } });
    await userEvent.click(screen.getByRole("button", { name: "Turn off Chibi" }));
    expect(screen.getByText("Active traits (0)")).toBeInTheDocument();
  });

  it("pure helpers: replaces, pendingCount, matches", () => {
    const withLong = S.applyTrait(saved, "long-legs", 2);
    expect(replaces(withLong, "short-legs")?.id).toBe("long-legs");
    expect(replaces(withLong, "long-legs")).toBeNull();
    expect(pendingCount(withLong, saved)).toBe(1);
    expect(pendingCount(S.applyTrait(withLong, "long-legs", 3), withLong)).toBe(1);
    expect(matches(S.presetById("huge-eyes")!, "EYES")).toBe(true);
    expect(matches(S.presetById("huge-eyes")!, "")).toBe(true);
  });
});
