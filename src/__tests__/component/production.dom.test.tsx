// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const run = vi.fn();
vi.mock("../../api", () => ({ api: { productionRun: (...a: unknown[]) => run(...a) }, errorText: (e: unknown) => String(e) }));
import { ProductionSheet } from "../../ProductionSheet";

const MONEY = { charged_usd: 1, committed_usd: 4, held_usd: 3, room_usd: 13 };
const ACTIVE = { run: "r1", status: "active", counts: { awaiting_approval: 2, planned: 1 }, money: MONEY, agreement_binding: true, needs_a_person: [], stale: [],
  waiting_batch: { n: 1, usd: 3, shots: ["B01-01", "B02-01"], provider: "fal", kind: "video", first: true },
  steps: [{ id: "P001", shot: "B01-01", kind: "video", provider: "fal", est_usd: 1, state: "awaiting_approval", attempts: 0 }] };

beforeEach(() => { run.mockReset(); run.mockImplementation((_d: string, a: string) => Promise.resolve(a === "observe" || a === "status" ? ACTIVE : { ok: true })); });
afterEach(cleanup);
const calls = () => run.mock.calls.map((c) => c[1]);

describe("Production run sheet", () => {
  it("shows the money and the waiting batch, and says nothing is queued here", async () => {
    render(<ProductionSheet dir="d" onClose={() => {}} />);
    await screen.findByText(/Batch 1 is waiting for you/);
    expect(screen.getByText(/Room \$13\.00/)).toBeTruthy();
    expect(screen.getByText(/This sheet does not queue anything/)).toBeTruthy();
    expect(calls()).not.toContain("record_queued");
  });
  it("declining sends only a decline for that batch", async () => {
    render(<ProductionSheet dir="d" onClose={() => {}} />);
    fireEvent.click(await screen.findByText("Decline and release the money"));
    await waitFor(() => expect(calls()).toContain("decline"));
    expect(run.mock.calls.find((c) => c[1] === "decline")![2]).toEqual({ batch: 1 });
  });
  it("says what pause does and does not do", async () => {
    render(<ProductionSheet dir="d" onClose={() => {}} />);
    fireEvent.click(await screen.findByText("Pause"));
    await screen.findByText(/still charged/);
  });
  it("shows a stale plan and who is needed as alerts", async () => {
    run.mockImplementation((_d: string, a: string) => Promise.resolve(a === "observe" ? { ...ACTIVE, stale: ["The coverage plan was edited after this run was planned."], needs_a_person: ["B01-01: retry limit reached"] } : { ok: true }));
    render(<ProductionSheet dir="d" onClose={() => {}} />);
    await screen.findByText(/coverage plan was edited/);
    expect(screen.getByText(/retry limit reached/)).toBeTruthy();
  });
});
