// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";

const pack = (active: boolean) => ({ name: "Mira", stale: false, pictures: ["a.png"], shared: {}, combined: false, shows: [], sheets: [],
  master: { n: 1, file: "a.png", use_style: false, use_proportions: false, change: "" },
  use: { ready: true, active, picks: { identity: "a.png", face: "f.png" }, options: [{ file: "a.png", label: "Approved master" }, { file: "f.png", label: "Details: Face close-up" }, { file: "w.png", label: "Poses: Walk" }] } });
const refgen = vi.fn(async (_d: string, action: string) => pack(action === "pack_use"));
vi.mock("../../api", () => ({ api: { refgen, renderCatalog: async () => [], mediaUrl: (p: string) => p }, AUTO_SHEET_MODEL: { kie: "m" }, errorText: String }));
const { PackTab } = await import("../../PackTab");
afterEach(cleanup);

describe("use in shots", () => {
  it("sends the chosen pictures, then offers to put the earlier ones back", async () => {
    const changed = vi.fn();
    render(<PackTab dir="d" item={{ id: "c1", kind: "character", name: "Mira", files: ["a.png"] } as never} unused onCut={() => {}} onShow={() => {}} onChanged={changed} />);
    fireEvent.change(await screen.findByLabelText("Full length picture"), { target: { value: "w.png" } });
    expect(screen.getByText(/No shot uses Mira yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Use in shots" }));
    expect(await screen.findByRole("button", { name: "Put the earlier pictures back" })).toBeTruthy();
    expect(refgen).toHaveBeenCalledWith("d", "pack_use", { id: "c1", picks: { identity: "a.png", face: "f.png", figure: "w.png" } });
    await waitFor(() => expect(changed).toHaveBeenCalled());
  });
  it("says when approved shots still use an earlier picture, and opens the choice", async () => {
    const review = vi.fn();
    render(<PackTab dir="d" item={{ id: "c1", kind: "character", name: "Mira", files: ["a.png"] } as never} behind={35} onReview={review} onCut={() => {}} onShow={() => {}} />);
    expect(await screen.findByText(/35 approved shots still use an earlier picture of Mira/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Choose which to move" }));
    expect(review).toHaveBeenCalled();
  });
});
