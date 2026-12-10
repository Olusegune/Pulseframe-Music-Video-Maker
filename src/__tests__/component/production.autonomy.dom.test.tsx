// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const run = vi.fn();
const auto = vi.fn();
vi.mock("../../api", () => ({ api: { productionRun: (...a: unknown[]) => run(...a), autonomy: (...a: unknown[]) => auto(...a) }, errorText: (e: unknown) => String(e) }));
import { AUTONOMY_PHRASE, ProductionSheet } from "../../ProductionSheet";

const MONEY = { charged_usd: 1, committed_usd: 4, held_usd: 0, room_usd: 13 };
const ACTIVE = { run: "r1", status: "active", counts: { queued: 2, planned: 4 }, money: MONEY, agreement_binding: true, needs_a_person: [], stale: [], waiting_batch: null, steps: [] };
const OFF: Record<string, unknown> = { enabled: false, expires: null as number | null, daily_cap_usd: 0, max_batches: 0, batches_made: 0, spent_today_usd: 0, ended: null, now_allowed: { ok: false, why: "off" },
  can_authorize: { ok: true, why: "" }, kinds: ["image"], max_hours: 12, default_hours: 4 };
const ON = { ...OFF, enabled: true, expires: Math.floor(Date.now() / 1000) + 7200, daily_cap_usd: 5, max_batches: 3, batches_made: 1, spent_today_usd: 1.5, now_allowed: { ok: true, why: "" } };

let state: Record<string, unknown>;
beforeEach(() => {
  state = OFF;
  run.mockReset(); auto.mockReset();
  run.mockResolvedValue(ACTIVE);
  auto.mockImplementation((_d: string, a: string) => {
    if (a === "status") return Promise.resolve(state);
    if (a === "authorize") { state = ON; return Promise.resolve({ enabled: true }); }
    if (a === "halt") { state = OFF; return Promise.resolve({ enabled: false }); }
    return Promise.resolve({ did: "nothing", why: "A batch is waiting for a person." });
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
const acts = () => auto.mock.calls.map((c) => c[1]);

describe("Run by itself", () => {
  it("is off by default, says pictures only, and does nothing until the phrase is typed exactly", async () => {
    render(<ProductionSheet dir="d" onClose={() => {}} />);
    const allow = await screen.findByRole("button", { name: "Allow it" });
    expect((allow as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Videos always wait for you/)).toBeTruthy();
    const box = screen.getByLabelText(`Type ${AUTONOMY_PHRASE} to allow it`);
    fireEvent.change(box, { target: { value: "run by itself" } });
    expect((allow as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(box, { target: { value: AUTONOMY_PHRASE } });
    expect((allow as HTMLButtonElement).disabled).toBe(false);
    expect(acts()).toEqual(["status"]);                      // nothing was authorized, nothing stepped
  });

  it("is blocked, with the reason, until the engine says it can be allowed", async () => {
    state = { ...OFF, can_authorize: { ok: false, why: "The first batch must be approved by a person on the price sheet before anything can run by itself." } };
    render(<ProductionSheet dir="d" onClose={() => {}} />);
    await screen.findByText(/first batch must be approved by a person/);
    fireEvent.change(screen.getByLabelText(`Type ${AUTONOMY_PHRASE} to allow it`), { target: { value: AUTONOMY_PHRASE } });
    expect((screen.getByRole("button", { name: "Allow it" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("allowing sends the limits and the typed phrase, then shows the running indicator and a halt button", async () => {
    render(<ProductionSheet dir="d" onClose={() => {}} />);
    fireEvent.change(await screen.findByLabelText(`Type ${AUTONOMY_PHRASE} to allow it`), { target: { value: AUTONOMY_PHRASE } });
    fireEvent.click(screen.getByRole("button", { name: "Allow it" }));
    await screen.findByText("Running by itself");
    const call = auto.mock.calls.find((c) => c[1] === "authorize")!;
    expect(call[2]).toEqual({ daily_cap_usd: 5, max_batches: 3, hours: 2, confirm: AUTONOMY_PHRASE });
    expect(screen.getByText(/1 of 3 batches/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Halt now" })).toBeTruthy();
  });

  it("halt turns it off at once", async () => {
    state = ON;
    render(<ProductionSheet dir="d" onClose={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Halt now" }));
    await screen.findByRole("button", { name: "Allow it" });
    expect(acts()).toContain("halt");
  });

  it("takes a step only while it is on and the sheet is open, and shows what it said", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    state = ON;
    const { unmount } = render(<ProductionSheet dir="d" onClose={() => {}} />);
    await screen.findByText("Running by itself");
    await act(async () => { await vi.advanceTimersByTimeAsync(4500); });
    await waitFor(() => expect(acts()).toContain("step"));
    await screen.findByText(/waiting for a person/);
    unmount();
    const before = acts().filter((a) => a === "step").length;
    await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
    expect(acts().filter((a) => a === "step").length).toBe(before);        // closing the sheet stops the ticking
  });

  it("never steps while it is off", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ProductionSheet dir="d" onClose={() => {}} />);
    await screen.findByRole("button", { name: "Allow it" });
    await act(async () => { await vi.advanceTimersByTimeAsync(180_000); });
    expect(acts()).not.toContain("step");
  });

  it("says why it stopped", async () => {
    state = { ...OFF, ended: { t: 1, why: "The price of this batch is not known, so it was not sent." } };
    render(<ProductionSheet dir="d" onClose={() => {}} />);
    await screen.findByText(/It stopped: The price of this batch is not known/);
  });
});
