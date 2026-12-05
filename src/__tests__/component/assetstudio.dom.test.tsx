// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(async () => null) }));

import { AssetStudio, describeAsset } from "../../AssetStudio";

const lib = {
  items: [{ id: "c1", kind: "character", name: "Ada", files: ["a.png"], current: "r_02",
    revisions: [{ id: "r_01", state: "archived", files: [{ path: "assets/revisions/x.png" }] }, { id: "r_02", state: "approved", files: [{ path: "assets/revisions/y.png" }], source: { how: "chosen" } }] },
  { id: "p1", kind: "prop", name: "Microphone", files: [] }],
  assign: { project: [], scenes: {}, shots: {} }, pinned: { c1: ["S01-01"] }, behind: { c1: ["S01-01"] },
};
const calls = (action: string) => fake.called("library").filter((c) => c.args?.action === action);

beforeEach(() => {
  fake.reset();
  fake.on("library", (a) => (a?.action === "storyboard" ? { shots: [{ id: "S01-01", scene: 1, references: [{ id: "c1" }] }, { id: "S01-02", scene: 1, references: [{ id: "c1" }] }] } : a?.action === "thumbs" ? {} : lib));
});
afterEach(cleanup);
const studio = () => render(<AssetStudio dir="C:\\p\\Song" scenes={[]} onClose={() => {}} onChanged={() => {}} />);

describe("the asset studio", () => {
  it("shows the chosen asset with its versions and the shots that use it", async () => {
    studio();
    const used = await screen.findByRole("complementary", { name: "Used in this film" });
    await waitFor(() => expect(used).toHaveTextContent("2 shots"));
    expect(within(used).getByRole("button", { name: "Review impact (1)" })).toBeInTheDocument();
    const main = screen.getByRole("region", { name: "Ada" });
    await userEvent.click(within(main).getByRole("tab", { name: "Versions" }));
    expect(within(main).getByText("In use")).toBeInTheDocument();
    expect(within(main).getByText("Earlier")).toBeInTheDocument();
  });

  it("sets what a picture is for, and creates a new asset with no picture and no render", async () => {
    studio();
    await userEvent.click(await screen.findByRole("tab", { name: "Details" }));
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: "What picture 1 is for" }), "pose");
    await waitFor(() => expect(calls("set_role")[0]?.args?.data).toEqual({ id: "c1", file: "a.png", role: "pose" }));
    await userEvent.click(screen.getByRole("button", { name: "Create asset" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Name of the asset" }), "Rooftop");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(calls("upsert")[0]?.args?.data).toMatchObject({ kind: "character", name: "Rooftop", files: [] }));
  });

  it("finds assets by name and kind, and groups the shots by scene", async () => {
    studio();
    const list = await screen.findByRole("navigation", { name: "Assets" });
    await userEvent.type(within(list).getByRole("searchbox", { name: "Find assets" }), "micro");
    expect(within(list).queryByRole("button", { name: /Ada/ })).toBeNull();
    expect(within(list).getByRole("button", { name: /Microphone/ })).toBeInTheDocument();
    await userEvent.clear(within(list).getByRole("searchbox"));
    await userEvent.click(within(list).getByRole("button", { name: "Props" }));
    expect(within(list).queryByRole("button", { name: /Ada/ })).toBeNull();
    expect(await screen.findByText("Scene 01")).toBeInTheDocument();
  });

  it("shows locked and flexible rules without repeating them in the description", () => {
    const item = { id: "x", kind: "wardrobe" as const, name: "Gown", files: [], locked_rules: ["green silk"], flexible_rules: ["folds"], notes: "Locked: green silk. May vary: folds. A ceremonial gown." };
    expect(describeAsset(item)).toBe("A ceremonial gown.");
  });

  it("asks for views of the chosen asset only, and queues nothing by opening", async () => {
    fake.on("refgen", () => ({ candidates: [], jobs: [] }));
    fake.on("key_status", () => ({}));
    fake.on("render_catalog", () => []);
    studio();
    await userEvent.click(await screen.findByRole("button", { name: "Make views…" }));
    await screen.findByRole("dialog", { name: "Make views" });
    const asked = fake.called("refgen").map((c) => c.args);
    expect(asked[0]).toMatchObject({ action: "status", data: { views: ["view_front__c1", "view_three_quarter__c1", "view_side__c1", "view_back__c1", "view_face__c1"] } });
    expect(asked.some((a) => a?.action === "queue")).toBe(false);
  });
});
