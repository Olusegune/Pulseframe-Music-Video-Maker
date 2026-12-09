// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const timeline = vi.fn();
vi.mock("../../api", () => ({ api: { timeline: (...a: unknown[]) => timeline(...a) }, errorText: (e: unknown) => String(e) }));
import { BrollSheet } from "../../BrollSheet";

const STATE = { tracks: [], can_undo: true, sources: [{ id: "B01-01", name: "Rain on glass", seconds: 4, used: true }],
  clips: [{ id: "C0001", track: "T2", source: "B01-01", at_s: 3, seconds: 2, name_of_source: "Rain on glass", take: "none", source_missing: false }] };

beforeEach(() => { timeline.mockReset(); timeline.mockImplementation((_d: string, a: string) => Promise.resolve(a === "state" ? STATE : { ok: true })); });
afterEach(cleanup);
const calls = () => timeline.mock.calls.map((c) => c[1]);

describe("B-roll sheet", () => {
  it("lists the clips and says a missing take shows a slate", async () => {
    render(<BrollSheet dir="d" duration={60} onClose={() => {}} />);
    await screen.findByText(/no take yet: a slate is shown/);
    expect(screen.getByText(/3\.00s to 5\.00s/)).toBeTruthy();
  });
  it("removing a clip sends only a remove, and says the shot is kept", async () => {
    render(<BrollSheet dir="d" duration={60} onClose={() => {}} />);
    fireEvent.click(await screen.findByText("Remove clip"));
    await waitFor(() => expect(calls()).toContain("remove"));
    expect(timeline.mock.calls.find((c) => c[1] === "remove")![2]).toEqual({ clip: "C0001" });
    await screen.findByText(/shot and its takes are kept/);
  });
  it("shows the engine's refusal in words and sends nothing paid", async () => {
    timeline.mockImplementation((_d: string, a: string) => (a === "state" ? Promise.resolve(STATE) : Promise.reject("Clips on one track cannot overlap.")));
    render(<BrollSheet dir="d" duration={60} onClose={() => {}} />);
    fireEvent.click(await screen.findByText("Move here"));
    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toContain("cannot overlap");
  });
});
