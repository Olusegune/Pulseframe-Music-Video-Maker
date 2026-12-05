// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssetImport } from "../../AssetImport";
import { ProducerImport } from "../../ProducerImport";
import { api } from "../../api";

vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(async () => ["C:/p/red_car.png", "C:/p/Ada.png"]) }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
beforeEach(() => { vi.spyOn(api, "mediaUrl").mockImplementation((p) => p); });

describe("importing picture files", () => {
  it("brings in only what stays ticked, and keeps a refused one on screen with the reason", async () => {
    const copy = vi.spyOn(api, "importReference").mockImplementation(async (_d, path) => ({ ref: `project:assets/refs/${path.split("/").pop()}`, kind: "image", name: "", path }));
    const save = vi.spyOn(api, "library").mockRejectedValue(new Error("There is already a character called Ada."));
    const imported = vi.fn();
    render(<AssetImport dir="C:/film" kinds={["character", "prop"]} kindLabel={{ character: "Character", prop: "Prop" }} extensions={["png"]}
      startKind="character" onClose={() => {}} onImported={imported} />);
    fireEvent.click(screen.getByRole("button", { name: /Choose pictures/ }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Bring in red car" }));
    fireEvent.click(screen.getByRole("button", { name: "Add 1 to the library" }));
    expect(await screen.findByText(/already a character called Ada/)).toBeTruthy();
    expect(copy).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("C:/film", "upsert", { kind: "character", name: "Ada", files: ["assets/refs/Ada.png"] });
    expect(imported).not.toHaveBeenCalled();
  });
});

describe("choosing from a ProducerOne package", () => {
  it("sends the unticked ones to be left out", async () => {
    const items = ["a", "b", "c"].map((n) => ({ id: `p1_${n}`, name: n.toUpperCase(), kind: "prop", preview: "" }));
    const run = vi.spyOn(api, "producer").mockImplementation(async (action) => (action === "inspect"
      ? { source: "production-one", title: "T", counts: { props: 3 }, files: 3, missing: [], song_file: null, items }
      : { added: ["A", "C"], updated: [], unchanged: [], skipped: [] }) as never);
    render(<ProducerImport into="C:/film" initial="C:/pkg.zip" onOpen={() => {}} onClose={() => {}} />);
    fireEvent.click(await screen.findByRole("checkbox", { name: /^B/ }));
    fireEvent.click(screen.getByRole("button", { name: "Add to this project" }));
    await waitFor(() => expect(run).toHaveBeenLastCalledWith("apply", "C:/pkg.zip", "C:/film", { skip: ["p1_b"] }));
  });
});
