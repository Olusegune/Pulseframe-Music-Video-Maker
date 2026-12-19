// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GovernanceSheet, standingLines } from "../../Governance";
import { api } from "../../api";

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

const part = (id: string, label: string, spends: string) => ({ id, label, uses_ai: true, what: `${label} does a thing.`, sends: "Sends words.", changes: "Suggests.", spends, spend_note: "Shows its price.", approval: "Apply.", undo: "Undo.", log: "agent/log.jsonl" });
const standing = { agreement: { signed: true, room_usd: 31.4, cap_usd: 40, uncertain: 1 }, unattended: { on: false, now_allowed: false, spent_today_usd: null, daily_cap_usd: null }, proposals_waiting: 2, last_agent_call: 1797000000, last_agent: "agent:claude" };
const activity = { total: 3, recorded_usd: 1.56, note: "A blank price is not zero.", rows: [
  { t: 1797000300, who: "you, in the upscale window", what: "upscale take S02-03", detail: "kie-topaz-video, ready", usd: 0.32, source: "upscale" },
  { t: 1797000200, who: "agent:claude", what: "proposed render_shots", detail: "pending", usd: 1.2, source: "proposal" },
  { t: 1797000100, who: "chat", what: "set_take_window", detail: "proposed", usd: null, source: "agent" }] };

const mockApi = () => vi.spyOn(api, "aiGovernance").mockImplementation(((_d: string, action: string) => Promise.resolve(action === "registry" ? { parts: [part("assistant", "Assistant and Director chat", "never"), part("autonomy", "Unattended batches", "inside a signed cap, pictures only")] } : action === "standing" ? standing : activity)) as never);

describe("the AI governance sheet", () => {
  it("says where the project stands in plain sentences", () => {
    const l = standingLines(standing);
    expect(l[0]).toContain("$31.40 of $40.00 is left"); expect(l[0]).toContain("1 charge is uncertain");
    expect(l[1]).toBe("Unattended batches are off.");
    expect(l[2]).toContain("2 suggestions waiting"); expect(l[2]).toContain("agent:claude");
    expect(standingLines({ ...standing, agreement: { signed: false, room_usd: null, cap_usd: null, uncertain: 0 }, proposals_waiting: 0, last_agent_call: null, last_agent: null }).join(" ")).toMatch(/No production agreement is signed.*no agent has been used here/);
  });

  it("lists each AI part with what it may change, what leaves the computer and what it can spend", async () => {
    const spy = mockApi();
    render(<GovernanceSheet dir="C:/film" onClose={() => {}} />);
    expect(await screen.findByText("Assistant and Director chat")).toBeTruthy();
    expect(screen.getByText(/never spends/)).toBeTruthy();
    expect(screen.getByText(/spends: inside a signed cap, pictures only/)).toBeTruthy();
    expect(screen.getAllByText("What leaves this computer").length).toBe(2);
    expect(spy.mock.calls.map((c) => c[1])).toEqual(["registry", "standing", "activity"]);       // only reads
  });

  it("shows what was done, newest first, filters it, and says a blank price is not zero", async () => {
    mockApi();
    render(<GovernanceSheet dir="C:/film" onClose={() => {}} />);
    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows[0].textContent).toContain("upscale take S02-03"); expect(rows[0].textContent).toContain("$0.32");
    fireEvent.click(screen.getByRole("button", { name: "Suggestions" }));
    expect(within(screen.getByRole("table")).getAllByRole("row").length).toBe(2);
    expect(screen.getByText(/add up to \$1\.56/)).toBeTruthy();
    expect(screen.getByText(/A blank price is not zero/)).toBeTruthy();
  });

  it("says so when nothing is recorded, and shows an error if the engine cannot answer", async () => {
    vi.spyOn(api, "aiGovernance").mockImplementation(((_d: string, action: string) => Promise.resolve(action === "registry" ? { parts: [] } : action === "standing" ? standing : { rows: [], total: 0, recorded_usd: 0, note: "" })) as never);
    render(<GovernanceSheet dir="C:/film" onClose={() => {}} />);
    expect(await screen.findByText("Nothing recorded yet.")).toBeTruthy();
    cleanup();
    vi.spyOn(api, "aiGovernance").mockRejectedValue(new Error("no engine"));
    render(<GovernanceSheet dir="C:/film" onClose={() => {}} />);
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});
