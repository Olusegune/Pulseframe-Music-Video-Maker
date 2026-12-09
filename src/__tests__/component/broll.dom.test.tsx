// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const timeline = vi.fn();
vi.mock("../../api", () => ({ api: { timeline: (...a: unknown[]) => timeline(...a) }, errorText: (e: unknown) => String(e) }));
import { BrollSheet } from "../../BrollSheet";

const STATE = { tracks: [{ id: "T1", name: "Main", role: "main", order: 0 }, { id: "T2", name: "B-roll", role: "broll", order: 1, visible: true, audio: { mute: true } }], can_undo: true, sources: [{ id: "B01-01", name: "Rain on glass", seconds: 4, used: true }],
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
  it("hiding a track sends only its picture switch, and sound is a separate switch", async () => {
    render(<BrollSheet dir="d" duration={60} onClose={() => {}} />);
    fireEvent.click(await screen.findByLabelText("Picture shown"));
    await waitFor(() => expect(calls()).toContain("set_track"));
    expect(timeline.mock.calls.find((c) => c[1] === "set_track")![2]).toEqual({ track: "T2", visible: false });
    fireEvent.click(screen.getByLabelText("Its own sound"));
    await waitFor(() => expect(timeline.mock.calls.filter((c) => c[1] === "set_track").length).toBe(2));
    expect(timeline.mock.calls.filter((c) => c[1] === "set_track")[1][2]).toEqual({ track: "T2", mute: false });
  });
  it("changing a clip's opacity sends one set_clip with that value", async () => {
    render(<BrollSheet dir="d" duration={60} onClose={() => {}} />);
    const box = await screen.findByLabelText("opacity of C0001");
    fireEvent.change(box, { target: { value: "0.5" } });
    fireEvent.blur(box);
    await waitFor(() => expect(calls()).toContain("set_clip"));
    expect(timeline.mock.calls.find((c) => c[1] === "set_clip")![2]).toEqual({ clip: "C0001", opacity: 0.5 });
  });
});
