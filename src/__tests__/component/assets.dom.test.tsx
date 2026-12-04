// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }) }));
const picked = vi.hoisted(() => ({ next: null as string | null }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(async () => picked.next) }));

import { LibrarySheet } from "../../Board";
import { AssetManager } from "../../Wizard";

const item = (id: string, name: string, over = {}) => ({ id, kind: "prop", name, files: [`assets/refs/${id}.png`], notes: "", ...over });
const lib = (items = [item("a1", "Coffee cup"), item("b2", "Neon sign", { kind: "lighting" })]) =>
  ({ items, assign: { project: items.map((i) => i.id), scenes: {}, shots: {} } });
const calls = (action: string) => fake.called("library").filter((c) => c.args?.action === action);

beforeEach(() => {
  fake.reset(); picked.next = null;
  fake.on("library", (a) => (a?.action === "library" ? lib() : a?.action === "thumbs" ? {} : a?.action === "bible" ? { world: "", rules: "", palette: "", avoid: "" } : lib()));
  fake.on("import_reference", (a) => ({ ref: `project:assets/refs/new-${String(a?.path).split(/[\\/]/).pop()}`, kind: "image", name: "n", path: "p" }));
});
afterEach(cleanup);

const sheet = () => render(<LibrarySheet dir="C:\\p\\Song" scenes={[]} onClose={() => {}} onChanged={() => {}} />);
const card = async (name: string) => (await screen.findByText(name)).closest(".lib-item") as HTMLElement;

describe("editing a reference in the library", () => {
  it("opens the form inside the card you clicked, not somewhere else on the sheet", async () => {
    sheet();
    const c = await card("Neon sign");
    await userEvent.click(within(c).getByRole("button", { name: "Edit Neon sign" }));
    expect(within(c).getByRole("textbox", { name: "Name" })).toHaveValue("Neon sign");
    expect(within(c).getByRole("combobox", { name: "Kind" })).toHaveValue("lighting");
    expect(screen.getAllByRole("textbox", { name: "Name" })).toHaveLength(1);
  });

  it("saves the new name, notes and kind against the same id, keeping its pictures", async () => {
    sheet();
    const c = await card("Coffee cup");
    await userEvent.click(within(c).getByRole("button", { name: "Edit Coffee cup" }));
    const name = within(c).getByRole("textbox", { name: "Name" });
    await userEvent.clear(name); await userEvent.type(name, "Blue mug");
    await userEvent.type(within(c).getByRole("textbox", { name: "Notes" }), "chipped rim");
    await userEvent.selectOptions(within(c).getByRole("combobox", { name: "Kind" }), "wardrobe");
    await userEvent.click(within(c).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls("upsert").length).toBe(1));
    expect(calls("upsert")[0].args?.data).toEqual({ id: "a1", kind: "wardrobe", name: "Blue mug", notes: "chipped rim", files: ["assets/refs/a1.png"] });
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull());
  });

  it("says why it could not save, in the card, and keeps the form open", async () => {
    fake.on("library", (a) => { if (a?.action === "upsert") throw "There is already a character called Sege."; return a?.action === "library" ? lib() : {}; });
    sheet();
    const c = await card("Coffee cup");
    await userEvent.click(within(c).getByRole("button", { name: "Edit Coffee cup" }));
    await userEvent.click(within(c).getByRole("button", { name: "Save changes" }));
    expect(await within(c).findByRole("alert")).toHaveTextContent("already a character");
    expect(within(c).getByRole("textbox", { name: "Name" })).toBeInTheDocument();
  });

  it("Cancel changes nothing", async () => {
    sheet();
    const c = await card("Coffee cup");
    await userEvent.click(within(c).getByRole("button", { name: "Edit Coffee cup" }));
    await userEvent.click(within(c).getByRole("button", { name: "Cancel" }));
    expect(calls("upsert")).toHaveLength(0);
    expect(within(c).queryByRole("textbox", { name: "Name" })).toBeNull();
  });

  it("adds a second picture to the reference and can take one out", async () => {
    picked.next = "C:\\pics\\side.png";
    sheet();
    const c = await card("Coffee cup");
    await userEvent.click(within(c).getByRole("button", { name: "Edit Coffee cup" }));
    await userEvent.click(within(c).getByRole("button", { name: "Add another picture…" }));
    await within(c).findByText("new-side.png");
    await userEvent.click(within(c).getByRole("button", { name: "Take a1.png out of this reference" }));
    await userEvent.click(within(c).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls("upsert").length).toBe(1));
    expect(calls("upsert")[0].args?.data).toMatchObject({ files: ["assets/refs/new-side.png"] });
  });
});

describe("replacing a picture", () => {
  it("asks first, imports the file and swaps it by id; nothing is saved if you say no", async () => {
    picked.next = "C:\\pics\\better.png";
    sheet();
    const c = await card("Coffee cup");
    await userEvent.click(within(c).getByRole("button", { name: "Replace the picture of Coffee cup" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/stay the same/);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(calls("replace")).toHaveLength(0);
    expect(fake.called("import_reference")).toHaveLength(0);

    await userEvent.click(within(c).getByRole("button", { name: "Replace the picture of Coffee cup" }));
    await userEvent.click(await screen.findByRole("button", { name: "Replace" }));
    await waitFor(() => expect(calls("replace").length).toBe(1));
    expect(calls("replace")[0].args?.data).toEqual({ id: "a1", file: "assets/refs/new-better.png", index: 0 });
  });

  it("does nothing when no file is chosen", async () => {
    sheet();
    const c = await card("Coffee cup");
    await userEvent.click(within(c).getByRole("button", { name: "Replace the picture of Coffee cup" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(calls("replace")).toHaveLength(0);
  });
});

describe("removing a reference", () => {
  it("confirms, removes, and offers Undo that puts it back by id", async () => {
    sheet();
    const c = await card("Coffee cup");
    await userEvent.click(within(c).getByRole("button", { name: "Remove Coffee cup" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/undo this right after/);
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(calls("delete").length).toBe(1));
    expect(calls("delete")[0].args?.data).toEqual({ id: "a1" });
    const note = await screen.findByRole("status");
    expect(note).toHaveTextContent("Removed “Coffee cup”");
    await userEvent.click(within(note).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(calls("restore").length).toBe(1));
    expect(calls("restore")[0].args?.data).toEqual({ id: "a1" });
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });

  it("removes nothing if you cancel", async () => {
    sheet();
    const c = await card("Coffee cup");
    await userEvent.click(within(c).getByRole("button", { name: "Remove Coffee cup" }));
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(calls("delete")).toHaveLength(0);
  });
});

describe("the new-project asset manager", () => {
  const manager = () => render(<AssetManager dir="C:\\p\\Song" kind="prop" items={lib().items as never} thumbs={{}} onClose={() => {}} onChanged={() => {}} onAdd={() => {}} />);

  it("edits name and notes in place and saves them by id", async () => {
    manager();
    await userEvent.click(screen.getAllByRole("button", { name: /^Edit / })[0]);
    const name = screen.getByRole("textbox", { name: "Name" });
    await userEvent.clear(name); await userEvent.type(name, "Mug");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls("upsert").length).toBe(1));
    expect(calls("upsert")[0].args?.data).toMatchObject({ id: "a1", name: "Mug", kind: "prop" });
  });

  it("shows a failed save instead of swallowing it", async () => {
    fake.on("library", () => { throw "That file is not in the project folder any more."; });
    manager();
    await userEvent.click(screen.getAllByRole("button", { name: /^Edit / })[0]);
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("not in the project folder");
  });

  it("replaces a picture and removes with undo", async () => {
    picked.next = "C:\\pics\\p.png";
    manager();
    await userEvent.click(screen.getByRole("button", { name: "Replace the picture of Coffee cup" }));
    await userEvent.click(await screen.findByRole("button", { name: "Replace" }));
    await waitFor(() => expect(calls("replace")[0]?.args?.data).toMatchObject({ id: "a1", index: 0 }));
    await userEvent.click(screen.getByRole("button", { name: "Remove Coffee cup" }));
    await userEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(calls("restore").length).toBe(1));
  });
});

describe("shots still on an earlier picture", () => {
  const affected = { id: "a1", name: "Coffee cup", current: null, shots: [{ id: "S01-01", picture: null, locked: false, approved: true, assumed: false },
    { id: "S01-02", picture: null, locked: true, approved: false, assumed: true }] };
  const held = { ...lib(), pinned: { a1: ["S01-01", "S01-02"] }, behind: { a1: ["S01-01", "S01-02"] } };
  beforeEach(() => { fake.on("library", (a) => (a?.action === "affected" ? affected : a?.action === "thumbs" ? {} : a?.action === "bible" ? { world: "", rules: "", palette: "", avoid: "" } : held)); });

  it("moves only the shots you tick, and a locked one cannot be ticked", async () => {
    sheet();
    await userEvent.click(await screen.findByRole("button", { name: "2 shots use an earlier picture" }));
    const dialog = await screen.findByRole("dialog", { name: "Shots using an earlier picture" });
    expect(within(dialog).getByRole("button", { name: "Use the new picture" })).toBeDisabled();
    const boxes = await within(dialog).findAllByRole("checkbox");
    expect(boxes[1]).toBeDisabled();
    await userEvent.click(boxes[0]);
    await userEvent.click(within(dialog).getByRole("button", { name: "Use the new picture" }));
    await waitFor(() => expect(calls("adopt")[0]?.args?.data).toEqual({ id: "a1", shots: ["S01-01"] }));
  });

  it("asks before removing a reference that approved shots hold", async () => {
    sheet();
    await userEvent.click(within(await card("Coffee cup")).getByRole("button", { name: "Remove Coffee cup" }));
    expect(await screen.findByText(/keep using its picture: S01-01, S01-02/)).toBeInTheDocument();
    expect(calls("delete")).toHaveLength(0);
  });
});
