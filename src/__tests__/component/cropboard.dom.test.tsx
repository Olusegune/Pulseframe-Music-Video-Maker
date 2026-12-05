// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CropBoard } from "../../CropBoard";
import { api } from "../../api";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("cutting part of a board out", () => {
  it("needs a box and a name, and sends the box as shares of the picture", async () => {
    vi.spyOn(api, "mediaUrl").mockImplementation((p) => p);
    const run = vi.spyOn(api, "library").mockResolvedValue({ items: [] } as never);
    render(<CropBoard dir="C:/film" item={{ id: "b", kind: "character", name: "Cast", files: ["a.png"] }} file="a.png"
      kinds={["character", "wardrobe"]} kindLabel={{ character: "Character", wardrobe: "Wardrobe" }} onClose={() => {}} onCut={() => {}} />);
    const go = screen.getByRole("button", { name: "Make it an asset" }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText("Name of the new asset"), { target: { value: "Ben" } });
    expect(go.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Left %"), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Width %"), { target: { value: "90" } });          // held inside the picture
    fireEvent.change(screen.getByLabelText("Height %"), { target: { value: "100" } });
    fireEvent.click(go);
    expect(await screen.findByText("Added: Ben.")).toBeTruthy();
    expect(run).toHaveBeenCalledWith("C:/film", "crop", { id: "b", file: "a.png", box: [0.5, 0, 0.5, 1], kind: "character", name: "Ben" });
    fireEvent.change(screen.getByLabelText("Save as"), { target: { value: "main" } });
    expect(screen.queryByLabelText("Name of the new asset")).toBeNull();
    fireEvent.change(screen.getByLabelText("Width %"), { target: { value: "20" } });
    fireEvent.change(screen.getByLabelText("Height %"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Save the cut" }));
    expect(await screen.findByText("Added: Ben, Cast's main picture.")).toBeTruthy();
    expect(run).toHaveBeenLastCalledWith("C:/film", "crop", { id: "b", file: "a.png", box: [0, 0, 0.2, 0.2], to: "main" });
  });
});
