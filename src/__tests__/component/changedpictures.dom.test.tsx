// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";

let behind: Record<string, string[]> = {};
const items = [{ id: "c1", kind: "character", name: "Mira", files: [] }, { id: "s1", kind: "set", name: "Platform", files: [] }, { id: "p1", kind: "prop", name: "Suitcase", files: [] }];
const library = vi.fn(async (_d: string, action: string) => action === "library" ? { items, behind }
  : action === "affected" ? { id: "c1", name: "Mira", current: null, shots: [{ id: "S1", picture: null, locked: false, approved: true, assumed: false }] } : {});
vi.mock("../../api", () => ({ api: { library, thumbs: async () => ({}), mediaUrl: (p: string) => p }, errorText: String }));
const { ChangedPictures } = await import("../../ChangedPictures");
afterEach(cleanup);

describe("changed pictures", () => {
  it("lists only the references with shots behind, most shots first, and counts each shot once", async () => {
    behind = { s1: ["S1"], c1: ["S1", "S2"] };
    render(<ChangedPictures dir="d" onClose={() => {}} onChanged={() => {}} />);
    expect(await screen.findByRole("status")).toHaveTextContent("2 shots hold an earlier picture.");
    expect(screen.getAllByRole("listitem").map((li) => li.querySelector("b")!.textContent)).toEqual(["Mira", "Platform"]);
    expect(screen.queryByText("Suitcase")).not.toBeInTheDocument();
  });

  it("opens the shots of one reference and comes back to the list", async () => {
    behind = { c1: ["S1"] };
    render(<ChangedPictures dir="d" onClose={() => {}} onChanged={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Choose which shots to move for Mira" }));
    fireEvent.click(await screen.findByRole("button", { name: "Keep as they are" }));
    expect(await screen.findByRole("heading", { name: "Changed pictures" })).toBeInTheDocument();
    expect(library).not.toHaveBeenCalledWith("d", "adopt", expect.anything());
  });

  it("says so when nothing is behind", async () => {
    behind = {};
    render(<ChangedPictures dir="d" onClose={() => {}} onChanged={() => {}} />);
    expect(await screen.findByText("Every shot that holds a picture is on the current one.")).toBeInTheDocument();
  });
});
