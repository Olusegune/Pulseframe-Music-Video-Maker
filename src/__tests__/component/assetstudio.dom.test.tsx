// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(async () => null) }));
vi.mock("../../ask", () => ({ ask: vi.fn(async () => true) }));

import { AssetStudio, describeAsset } from "../../AssetStudio";
import { ask } from "../../ask";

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
    await userEvent.click(screen.getByRole("button", { name: "Create without a picture" }));
    await waitFor(() => expect(calls("upsert")[0]?.args?.data).toMatchObject({ kind: "character", name: "Rooftop", files: [] }));
  });

  it("offers a master picture for a place, and only for a place", async () => {
    fake.on("library", (x) => (x?.action === "storyboard" ? { shots: [] } : x?.action === "thumbs" ? {} : {
      ...lib, items: [...lib.items, { id: "s1", kind: "set", name: "Rooftop", files: ["wide.png", "other.png"], roles: {} }] }));
    studio();
    await userEvent.click(await screen.findByRole("tab", { name: "Details" }));
    expect(screen.queryByRole("option", { name: "Master picture of this place" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Rooftop" }));
    await userEvent.click(await screen.findByRole("tab", { name: "Details" }));
    expect(screen.getByText(/Choose one picture as the master/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "What picture 2 is for" }), "master");
    await waitFor(() => expect(calls("set_role")[0]?.args?.data).toEqual({ id: "s1", file: "other.png", role: "master" }));
  });

  it("finds assets by name and kind, and groups the shots by scene", async () => {
    studio();
    const list = await screen.findByRole("navigation", { name: "Assets" });
    await userEvent.type(within(list).getByRole("searchbox", { name: "Find assets" }), "micro");
    expect(within(list).queryByRole("button", { name: "Ada" })).toBeNull();
    expect(within(list).getByRole("button", { name: "Microphone" })).toBeInTheDocument();
    await userEvent.clear(within(list).getByRole("searchbox"));
    await userEvent.click(within(list).getByRole("button", { name: "Props" }));
    expect(within(list).queryByRole("button", { name: "Ada" })).toBeNull();
    expect(await screen.findByText("Scene 01")).toBeInTheDocument();
  });

  it("shows locked and flexible rules without repeating them in the description", () => {
    const item = { id: "x", kind: "wardrobe" as const, name: "Gown", files: [], locked_rules: ["green silk"], flexible_rules: ["folds"], notes: "Locked: green silk. May vary: folds. A ceremonial gown." };
    expect(describeAsset(item)).toBe("A ceremonial gown.");
  });

  it("says why Create is greyed out, and creates from the dialog with Enter", async () => {
    studio();
    await userEvent.click(await screen.findByRole("button", { name: "Create asset" }));
    const dialog = screen.getByRole("dialog", { name: "Create an asset" });
    expect(within(dialog).getByRole("button", { name: "Create without a picture" })).toBeDisabled();
    expect(dialog).toHaveTextContent("Type a name to continue.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Prop" }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Name of the asset" }), "Lamp{Enter}");
    await waitFor(() => expect(calls("upsert")[0]?.args?.data).toMatchObject({ kind: "prop", name: "Lamp" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Create an asset" })).toBeNull());
  });

  it("creates and generates from the Create window, only after the price, with help writing the words", async () => {
    fake.on("refgen", (a) => (a?.action === "estimate" ? { usd: 0.05, basis: "", title: "Test model", shape: "16:9" }
      : a?.action === "improve" ? { prompt: "A tall brass lamp", source: "ai", add: [] } : { candidates: [], jobs: [] }));
    fake.on("key_status", () => ({ kie: true }));
    fake.on("render_catalog", () => []);
    vi.mocked(ask).mockClear();
    vi.mocked(ask).mockResolvedValueOnce(false);
    studio();
    await userEvent.click(await screen.findByRole("button", { name: "Create asset" }));
    const dialog = within(screen.getByRole("dialog", { name: "Create an asset" }));
    await userEvent.type(dialog.getByRole("textbox", { name: "Name of the asset" }), "Lamp");
    await userEvent.type(dialog.getByRole("textbox", { name: "Describe it" }), "lamp");
    await userEvent.click(dialog.getByRole("button", { name: "Help me write it" }));
    await userEvent.click(await dialog.findByRole("button", { name: "Use this wording" }));
    expect(dialog.getByRole("textbox", { name: "Describe it" })).toHaveValue("A tall brass lamp");
    await userEvent.selectOptions(dialog.getByRole("combobox", { name: "Picture shape" }), "3:2");
    expect(await dialog.findByText("This model makes 16:9, the nearest to 3:2.")).toBeInTheDocument();
    const go = dialog.getByRole("button", { name: "Create and generate…" });
    await waitFor(() => expect(go).toBeEnabled());
    const queued = () => fake.called("refgen").filter((c) => c.args?.action === "queue");
    await userEvent.click(go);
    expect(vi.mocked(ask).mock.lastCall?.[0]).toContain("about $0.05");
    expect(calls("upsert")).toHaveLength(0);
    expect(queued()).toHaveLength(0);
    await userEvent.click(go);
    await waitFor(() => expect(queued()).toHaveLength(1));
    const key = calls("upsert")[0].args?.data as { id: string };
    expect(queued()[0].args?.data).toMatchObject({ ids: [key.id], confirmed: true, prompts: { [key.id]: { text: "A tall brass lamp", shape: "3:2" } } });
  });

  it("generates from your own words only after the price is confirmed", async () => {
    fake.on("refgen", (a) => (a?.action === "estimate" ? { usd: 0.05, basis: "", title: "Test model" } : { candidates: [], jobs: [] }));
    fake.on("key_status", () => ({ kie: true }));
    fake.on("render_catalog", () => []);
    vi.mocked(ask).mockResolvedValueOnce(false);
    studio();
    const box = await screen.findByRole("textbox", { name: "Describe it" });
    await userEvent.clear(box);
    await userEvent.type(box, "Ada in a green coat");
    const go = screen.getByRole("button", { name: "Generate…" });
    await waitFor(() => expect(go).toBeEnabled());
    const queued = () => fake.called("refgen").filter((c) => c.args?.action === "queue");
    await userEvent.click(go);
    expect(vi.mocked(ask).mock.lastCall?.[0]).toContain("about $0.05");
    expect(queued()).toHaveLength(0);
    await userEvent.click(go);
    await waitFor(() => expect(queued()[0]?.args?.data).toMatchObject({ ids: ["c1"], confirmed: true, prompts: { c1: { text: "Ada in a green coat", use_picture: true } } }));
  });

  it("refines a result: it becomes the reference, with help and a shape, on the asset's own page", async () => {
    fake.on("refgen", (a) => (a?.action === "estimate" ? { usd: 0.05, basis: "", title: "Test model" }
      : a?.action === "improve" ? { prompt: "Ada, better said", source: "ai", add: [] }
      : { candidates: [], jobs: [{ id: "j1", asset_id: "c1", state: "ready", output: "generations/r.png" }] }));
    fake.on("key_status", () => ({ kie: true }));
    fake.on("render_catalog", () => []);
    vi.mocked(ask).mockResolvedValueOnce(true);
    studio();
    await userEvent.click(await screen.findByRole("button", { name: "Refine" }));
    expect(screen.getByRole("img", { name: "Reference 1" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Help me write it" }));
    await userEvent.click(await screen.findByRole("button", { name: "Use this wording" }));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Picture shape" }), "1:1");
    const go = screen.getByRole("button", { name: "Generate…" });
    await waitFor(() => expect(go).toBeEnabled());
    await userEvent.click(go);
    await waitFor(() => expect(fake.called("refgen").find((c) => c.args?.action === "queue")?.args?.data)
      .toMatchObject({ confirmed: true, prompts: { c1: { text: "Ada, better said", use_picture: false, refs: ["generations/r.png"], shape: "1:1" } } }));
  });

  it("deletes one from its card, and several at once, with the shots named and a way back", async () => {
    studio();
    await userEvent.click(await screen.findByRole("button", { name: "Delete Ada" }));
    expect(vi.mocked(ask).mock.lastCall?.[0]).toContain("S01-02");
    await waitFor(() => expect(calls("delete")[0]?.args?.data).toEqual({ id: "c1" }));
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(calls("restore")[0]?.args?.data).toEqual({ id: "c1" }));
    await userEvent.click(screen.getByRole("button", { name: "Select" }));
    const list = screen.getByRole("navigation", { name: "Assets" });
    await userEvent.click(within(list).getByRole("button", { name: "Ada" }));
    await userEvent.click(within(list).getByRole("button", { name: "Microphone" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete selected…" }));
    await waitFor(() => expect(calls("delete").map((c) => c.args?.data)).toEqual([{ id: "c1" }, { id: "c1" }, { id: "p1" }]));
    expect(await screen.findByText("Removed “2 assets”.")).toBeInTheDocument();
  });

  it("asks for views of the chosen asset only, and queues nothing by opening", async () => {
    fake.on("refgen", () => ({ candidates: [], jobs: [] }));
    fake.on("key_status", () => ({}));
    fake.on("render_catalog", () => []);
    studio();
    await userEvent.click(await screen.findByRole("button", { name: "Make views…" }));
    await screen.findByRole("dialog", { name: "Make views" });
    const asked = fake.called("refgen").map((c) => c.args);
    expect(asked.find((a) => (a?.data as { views?: string[] })?.views)).toMatchObject({ action: "status", data: { views: ["view_front__c1", "view_three_quarter__c1", "view_side__c1", "view_back__c1", "view_face__c1"] } });
    expect(asked.some((a) => a?.action === "queue")).toBe(false);
  });
});

describe("merging a duplicate asset", () => {
  it("asks first, then keeps the one on screen and removes the other", async () => {
    const two = { ...lib, items: [...lib.items, { id: "c2", kind: "character", name: "Ada copy", files: [] }] };
    fake.on("library", (a) => (a?.action === "storyboard" ? { shots: [] } : a?.action === "thumbs" ? {} : two));
    studio();
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Merge a duplicate into this asset" }), "c2");
    await waitFor(() => expect(calls("merge")[0]?.args?.data).toEqual({ keep: "c1", id: "c2" }));
    expect(ask).toHaveBeenCalled();
  });

  it("saves a character's proportions with the words that will be sent, and offers none for a prop", async () => {
    studio();
    await userEvent.click(await screen.findByRole("tab", { name: "Proportions" }));
    expect(screen.getByRole("button", { name: "Save proportions" })).toBeDisabled();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Starting point" }), "elongated");
    expect(screen.getByRole("img", { name: "Illustration: Starting points." })).toBeInTheDocument();          // the supplied picture leads, and follows what was touched
    await userEvent.click(screen.getByRole("tab", { name: "Diagram" }));
    expect(screen.getByRole("img", { name: "Diagram of the target proportions" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save proportions" }));
    await waitFor(() => expect(calls("set_proportions")[0]?.args?.data).toMatchObject({ id: "c1", profile: { preset: "elongated" }, words: expect.stringContaining("long legs") }));
    expect(fake.called("queue_render")).toHaveLength(0);
    await userEvent.click(within(screen.getByRole("navigation", { name: "Assets" })).getByRole("button", { name: "Microphone" }));
    expect(screen.queryByRole("tab", { name: "Proportions" })).toBeNull();
  });
});

it("saves new proportions before opening generation, then sends both design switches", async () => {
  let current: unknown = lib;
  fake.on("library", (a) => {
    if (a?.action === "set_proportions") {
      const data = a.data as { profile: unknown; words: string };
      current = { ...lib, items: lib.items.map((i) => i.id === "c1" ? { ...i, proportions: { profile: data.profile, words: data.words } } : i) };
    }
    return a?.action === "storyboard" ? { shots: [] } : a?.action === "thumbs" ? {} : current;
  });
  fake.on("refgen", (a) => a?.action === "estimate" ? { usd: 0.05, basis: "", title: "Test model" } : { candidates: [], jobs: [] });
  fake.on("key_status", () => ({ kie: true }));
  fake.on("render_catalog", () => []);
  vi.mocked(ask).mockResolvedValue(true);
  studio();
  await userEvent.click(await screen.findByRole("tab", { name: "Proportions" }));
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Starting point" }), "elongated");
  await userEvent.click(screen.getByRole("button", { name: "Save & generate a candidate…" }));
  await screen.findByRole("checkbox", { name: "Apply saved body & face proportions" });
  expect(calls("set_proportions")).toHaveLength(1);
  expect(fake.called("refgen").filter((c) => c.args?.action === "queue")).toHaveLength(0);
  const go = screen.getByRole("button", { name: "Generate…" });
  await waitFor(() => expect(go).toBeEnabled());
  await userEvent.click(go);
  await waitFor(() => expect(fake.called("refgen").find((c) => c.args?.action === "queue")?.args?.data).toMatchObject({ confirmed: true, prompts: { c1: { use_style: true, use_proportions: true, use_picture: true } } }));
});

it("inspects the original result in a separate viewer without approving it", async () => {
  fake.on("refgen", () => ({ candidates: [], jobs: [{ id: "j1", asset_id: "c1", state: "ready", output: "generations/full.png" }] }));
  studio();
  await userEvent.click(await screen.findByRole("button", { name: "Inspect full size: Result for Ada" }));
  const viewer = screen.getByRole("dialog", { name: "Inspect Result for Ada" });
  expect(within(viewer).getByRole("img", { name: "Full-size Result for Ada" })).toHaveAttribute("src", expect.stringContaining("generations/full.png"));
  await userEvent.click(within(viewer).getByRole("button", { name: "Actual pixels" }));
  expect(within(viewer).getByRole("button", { name: "Fit picture" })).toHaveAttribute("aria-pressed", "true");
  await userEvent.click(within(viewer).getByRole("button", { name: "Back to results" }));
  expect(screen.queryByRole("dialog", { name: "Inspect Result for Ada" })).toBeNull();
  expect(fake.called("refgen").filter((c) => ["use", "queue"].includes(String(c.args?.action)))).toHaveLength(0);
});

it("shows an incompatible-model estimate error instead of waiting forever", async () => {
  fake.on("refgen", (a) => { if (a?.action === "estimate") throw new Error("Choose an image-editing model"); return { candidates: [], jobs: [] }; });
  studio();
  expect(await screen.findByRole("alert")).toHaveTextContent("Choose an image-editing model");
  expect(screen.getByRole("button", { name: "Generate…" })).toBeDisabled();
});
