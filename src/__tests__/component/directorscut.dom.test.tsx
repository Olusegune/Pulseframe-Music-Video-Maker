// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";

const item = (id: string, group: string, what: string) => ({ id, group, what, why: "Because.", shots: ["S1"], op: {}, before: "a", after: "b", gain_s: 0 });
const plan = {
  style: "sleek", imported: true, notes: ["This film was brought in as one finished video."], state: null,
  findings: [{ id: "f1", level: "info", title: "Two cuts land off the beat", detail: "Details.", fix: true }],
  pass: { id: "p1", style: "sleek", label: "Sleek", scenes: [], needs: [], items: [item("a", "transitions", "S2: dissolve in"), item("b", "colour", "Match the colour")],
    numbers: { cuts_on_beat: { before: 40, after: 40 }, footage_left_out_s: { before: 0, after: 0 }, transition_kinds: { before: 0, after: 1 } } },
};
const directorsCut = vi.fn(async (_d: string, action: string) => action === "plan" ? plan : action === "make" ? { before: "v1", after: "v2", applied: 1, skipped: [], suggestions: 1 } : {});
const editPass = vi.fn(async () => ({ styles: [] }));
vi.mock("../../api", () => ({ api: { directorsCut, editPass }, errorText: String }));
const { DirectorsCutSheet } = await import("../../DirectorsCutSheet");
afterEach(() => { cleanup(); directorsCut.mockClear(); });

describe("Create Director's Cut", () => {
  it("shows the plan and the review, makes only the ticked changes, and can put the original back", async () => {
    const changed = vi.fn();
    render(<DirectorsCutSheet dir="/p" onClose={() => {}} onChanged={changed} />);
    expect(await screen.findByText(/brought in as one finished video/)).toBeTruthy();
    expect(screen.getByText("Two cuts land off the beat")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: /Match the colour/ }));
    fireEvent.click(screen.getByRole("button", { name: "Make the Director's Cut (1)" }));
    await waitFor(() => expect(directorsCut).toHaveBeenCalledWith("/p", "make", { style: "sleek", only: ["a"] }));
    expect(await screen.findByText(/Done: 1 change made/)).toBeTruthy();
    expect(screen.getByText(/nothing from the review was applied/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Put the original back" }));
    await waitFor(() => expect(directorsCut).toHaveBeenCalledWith("/p", "put_back"));
    expect(await screen.findByText("The original is back.")).toBeTruthy();
    expect(changed).toHaveBeenCalledTimes(2);
  });
  it("re-plans in another style and makes nothing until asked", async () => {
    render(<DirectorsCutSheet dir="/p" onClose={() => {}} />);
    await screen.findByText(/brought in/);
    fireEvent.click(screen.getByRole("radio", { name: /Kinetic/ }));
    await waitFor(() => expect(directorsCut).toHaveBeenCalledWith("/p", "plan", { style: "kinetic" }));
    expect(directorsCut.mock.calls.some((c) => c[1] === "make")).toBe(false);
  });
});
