// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { ShotRefs } from "../../ShotRefs";
import type { BoardShot, Library } from "../../api";

const items = [
  { id: "r1", kind: "character", name: "Sege", files: ["a.png"], notes: "" },
  { id: "r2", kind: "character", name: "Amara", files: ["b.png"], notes: "" },
  { id: "r3", kind: "prop", name: "Suitcase", files: ["c.png"], notes: "" }];
const library = { items, assign: { project: [], scenes: {}, shots: {} } } as unknown as Library;
const shot = { id: "S01-01", references: [{ id: "r1", from: "project" }, { id: "r3", from: "scene" }] } as unknown as BoardShot;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("the pictures used in a shot", () => {
  it("starts folded with the count in its header, and opens to the pictures", () => {
    const { container } = render(<ShotRefs dir="p" shot={shot} library={library} thumbs={{}} want={vi.fn()} onChanged={vi.fn()} />);
    const details = container.querySelector("details") as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(screen.getByText("Pictures used in this shot")).toBeInTheDocument();
    expect(screen.getByText("2 on")).toBeInTheDocument();
    details.open = true;
    fireEvent(details, new Event("toggle"));
    expect(localStorage.getItem("pf-fold-shotrefs")).toBe("1");
    expect(screen.getByRole("button", { name: /Sege/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Amara/ })).toHaveAttribute("aria-pressed", "false");
  });
  it("offers only the pose picture for a project with no pictures", () => {
    const { container } = render(<ShotRefs dir="p" shot={shot} library={{ items: [], assign: { project: [], scenes: {}, shots: {} } } as unknown as Library} thumbs={{}} want={vi.fn()} onChanged={vi.fn()} />);
    expect(container.querySelector("details")).not.toBeNull();
    expect(screen.getByRole("button", { name: /Add a pose picture/ })).toBeInTheDocument();
    expect(screen.queryByText(/Click a picture to turn it on or off/)).toBeNull();
  });
});
