// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const stylebible = vi.fn();
vi.mock("../../api", async (orig) => ({ ...(await orig<typeof import("../../api")>()), api: { stylebible: (...a: unknown[]) => stylebible(...a) } }));
import { ShotLook } from "../../ShotLook";

const read = { style: { id: "claymation", name: "Claymation", prompt: "" }, styles: [{ id: "claymation", name: "Claymation", group: "", description: "" }, { id: "anime", name: "Anime", group: "", description: "" }],
  bible: {}, scenes: [], shots: {}, precedence: [], line: "", impact: { style: "claymation", keyframes: 0, takes: 0, shots: [] } };
afterEach(() => { cleanup(); stylebible.mockReset(); });

describe("the look of one shot", () => {
  it("offers the other looks, saves a pick for this shot only and reports the new state", async () => {
    stylebible.mockResolvedValue({ ...read, shots: { "S01-01": "anime" } });
    const onChanged = vi.fn();
    render(<ShotLook dir="p" shotId="S01-01" own={read} filmLook="claymation" sceneLook="claymation" onChanged={onChanged} />);
    expect(screen.getByRole("option", { name: /Same as its film \(Claymation\)/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Look for this shot"), { target: { value: "anime" } });
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(stylebible).toHaveBeenCalledWith("p", "set_shot", { shot: "S01-01", style: "anime" });
  });
  it("goes back to the scene's look with the first option", async () => {
    stylebible.mockResolvedValue(read);
    render(<ShotLook dir="p" shotId="S01-01" own={{ ...read, shots: { "S01-01": "anime" } }} filmLook="claymation" sceneLook="claymation" onChanged={() => {}} />);
    fireEvent.change(screen.getByLabelText("Look for this shot"), { target: { value: "" } });
    await waitFor(() => expect(stylebible).toHaveBeenCalledWith("p", "set_shot", { shot: "S01-01", style: null }));
  });
});
