// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("../../ask", () => ({ ask: vi.fn(async () => false) }));
import { PackTab, type Pack } from "../../PackTab";
import { ask } from "../../ask";

const shows = ["face", "full_body", "side", "back"].map((id) => ({ id, label: id, unseen: `unseen ${id}` }));
const base: Pack = { name: "Ada", master: null, stale: false, pictures: ["a.png"], shared: {}, combined: false, shows,
  sheets: [{ id: "turnaround", title: "Turnaround", contact_sheet: null, panels: [{ id: "pack_turnaround.front__c1", key: "front", label: "Front", status: "not_started", file: null, outdated: false, inferred: [], job: null }] }] };
const item = { id: "c1", kind: "character" as const, name: "Ada", files: ["a.png"] };
const show = (pack: Pack) => {
  fake.on("refgen", (a) => (a?.action === "estimate" ? { count: 1, title: "Model", usd: 0.12 } : pack));
  render(<PackTab dir="p" item={item} onCut={() => {}} onShow={() => {}} />);
};
const sent = (action: string) => fake.called("refgen").filter((c) => c.args?.action === action);

afterEach(() => { cleanup(); fake.reset(); vi.mocked(ask).mockClear(); });

describe("character reference pack", () => {
  it("approves a master only after naming one person and approving what is inferred", async () => {
    const user = userEvent.setup();
    show(base);
    const approve = await screen.findByRole("button", { name: "Approve as master" });
    await user.click(screen.getByLabelText(/shows only Ada/));
    expect(screen.getByText(/Must be inferred/)).toBeTruthy();
    expect((approve as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByLabelText(/I approve drawing the unseen parts/));
    await user.click(approve);
    expect(sent("pack_master")[0].args?.data).toMatchObject({ file: "a.png", only_them: true, use_style: false, use_proportions: false });
  });

  it("shows the price and sends nothing when it is not confirmed", async () => {
    const user = userEvent.setup();
    show({ ...base, master: { n: 1, file: "a.png", use_style: false, use_proportions: false, change: "" } });
    await user.click(await screen.findByRole("checkbox", { name: /^Turnaround/ }));
    expect(await screen.findByText(/1 pictures, about \$0\.12/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Generate…" }));
    expect(ask).toHaveBeenCalled();
    expect(sent("queue")).toHaveLength(0);
  });

  it("says what is being made and opens a sheet that has something to review", async () => {
    const panel = base.sheets[0].panels[0];
    show({ ...base, master: { n: 1, file: "a.png", use_style: false, use_proportions: false, change: "" }, sheets: [{ ...base.sheets[0], panels: [
      { ...panel, status: "generating" }, { ...panel, id: "pack_turnaround.side__c1", label: "Side", status: "review", job: { id: "j1", output: "o.png", error: null } }] }] });
    expect(await screen.findByText("1 of 2 finished. This updates by itself; you can keep working.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Approve" })).toBeTruthy();
    expect(screen.getByText("Hide the turnaround panels")).toBeTruthy();
  });
});
