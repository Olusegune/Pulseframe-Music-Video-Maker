// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const timeline = vi.fn();
const queueRender = vi.fn();
const resolveJob = vi.fn();
const library = vi.fn();
vi.mock("../../Render", () => ({ ConfirmRender: ({ onConfirm }: { onConfirm: () => void }) => <button onClick={onConfirm}>Yes, send</button> }));
vi.mock("../../api", () => ({ api: { timeline: (...a: unknown[]) => timeline(...a), queueRender: (...a: unknown[]) => queueRender(...a), resolveJob: (...a: unknown[]) => resolveJob(...a), library: (...a: unknown[]) => library(...a), mediaUrl: (p: string) => p, routing: () => Promise.resolve({ image: { provider: "google", model: "gemini-nano-banana-3" }, pins: { video: { provider: "fal", model: "alibaba/happy-wan/reference-to-video" } } }) }, errorText: (e: unknown) => String(e) }));
import { BrollSheet } from "../../BrollSheet";

const STATE = { tracks: [{ id: "T1", name: "Main", role: "main", order: 0 }, { id: "T2", name: "B-roll", role: "broll", order: 1, visible: true, audio: { mute: true } }], can_undo: true, sources: [{ id: "B01-01", name: "Rain on glass", seconds: 4, used: true }],
  clips: [{ id: "C0001", track: "T2", source: "B01-01", at_s: 3, seconds: 2, name_of_source: "Rain on glass", take: "none", source_missing: false }] };

beforeEach(() => { queueRender.mockReset(); queueRender.mockResolvedValue([]); timeline.mockReset(); timeline.mockImplementation((_d: string, a: string) => Promise.resolve(a === "state" ? STATE : { ok: true })); });
afterEach(cleanup);
const calls = () => timeline.mock.calls.map((c) => c[1]);

describe("B-roll sheet", () => {
  const open = (extra = {}) => render(<BrollSheet dir="d" duration={60} time={10} onClose={() => {}} {...extra} />);
  const block = async () => await screen.findByRole("button", { name: /Rain on glass, 0:03\.0 to 0:05\.0/ });
  it("shows the clip on a timeline and says a missing take shows a card", async () => {
    open();
    expect((await block()).getAttribute("aria-label")).toMatch(/No take yet: a card is shown/);
  });
  it("describing a cutaway adds the shot and places it at the playhead, sending nothing paid", async () => {
    timeline.mockImplementation((_d: string, a: string) => Promise.resolve(a === "state" ? STATE : a === "add_source" ? { source: "B02-01" } : { clip: "C0002" }));
    open();
    fireEvent.change(await screen.findByPlaceholderText(/Rain running down/), { target: { value: "A moth" } });
    fireEvent.click(screen.getByRole("button", { name: "Add at 0:10.0" }));
    await waitFor(() => expect(calls()).toContain("place"));
    expect(timeline.mock.calls.find((c) => c[1] === "add_source")![2]).toMatchObject({ description: "A moth", seconds: 4 });
    expect(timeline.mock.calls.find((c) => c[1] === "place")![2]).toMatchObject({ source: "B02-01", at: 10, track: "T2" });
    expect(calls().every((c) => ["state", "add_source", "place"].includes(c as string))).toBe(true);
  });
  it("the arrow key moves a selected clip by a quarter second; Delete takes it off and says the shot is kept", async () => {
    open();
    const b = await block();
    fireEvent.keyDown(b, { key: "ArrowRight" });
    await waitFor(() => expect(calls()).toContain("move"));
    expect(timeline.mock.calls.find((c) => c[1] === "move")![2]).toEqual({ clip: "C0001", at: 3.25 });
    fireEvent.keyDown(b, { key: "Delete" });
    await waitFor(() => expect(calls()).toContain("remove"));
    expect(timeline.mock.calls.find((c) => c[1] === "remove")![2]).toEqual({ clip: "C0001" });
    await screen.findByText(/shot and its takes are kept/);
  });
  it("shows the engine's refusal in words", async () => {
    timeline.mockImplementation((_d: string, a: string) => (a === "state" ? Promise.resolve(STATE) : Promise.reject("Clips on one track cannot overlap.")));
    open();
    fireEvent.keyDown(await block(), { key: "ArrowRight" });
    expect((await screen.findByRole("alert")).textContent).toContain("cannot overlap");
  });
  it("Shown sends only the picture switch, and Sound is a separate switch", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Shown" }));
    await waitFor(() => expect(calls()).toContain("set_track"));
    expect(timeline.mock.calls.find((c) => c[1] === "set_track")![2]).toEqual({ track: "T2", visible: false });
    fireEvent.click(screen.getByRole("button", { name: "Sound" }));
    await waitFor(() => expect(timeline.mock.calls.filter((c) => c[1] === "set_track").length).toBe(2));
    expect(timeline.mock.calls.filter((c) => c[1] === "set_track")[1][2]).toEqual({ track: "T2", mute: false });
  });
  it("selecting a clip shows its sliders; releasing the opacity slider sends one set_clip", async () => {
    open();
    fireEvent.click(await block());
    const box = await screen.findByLabelText("opacity of C0001");
    fireEvent.change(box, { target: { value: "0.5" } });
    fireEvent.keyUp(box);
    await waitFor(() => expect(calls()).toContain("set_clip"));
    expect(timeline.mock.calls.filter((c) => c[1] === "set_clip").length).toBe(1);
    expect(timeline.mock.calls.find((c) => c[1] === "set_clip")![2]).toEqual({ clip: "C0001", opacity: 0.5 });
  });
  it("Lock sends one lock for the selected clip", async () => {
    open();
    fireEvent.click(await block());
    fireEvent.click(await screen.findByRole("button", { name: "Lock" }));
    await waitFor(() => expect(calls()).toContain("lock"));
    expect(timeline.mock.calls.find((c) => c[1] === "lock")![2]).toEqual({ clip: "C0001", value: true });
  });
  it("Make the pictures shows the price sheet first and only then sends one image job for the cutaway", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: /Make the 1 picture/ }));
    expect(queueRender).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByText("Yes, send"));
    await waitFor(() => expect(queueRender).toHaveBeenCalled());
    expect(queueRender.mock.calls[0].slice(0, 3)).toEqual(["d", ["B01-01"], "google"]);
    expect(queueRender.mock.calls[0][6]).toBe("image");
  });
  it("a picture that was made but not confirmed is shown, and Check again asks the service with no new charge", async () => {
    resolveJob.mockResolvedValue({ id: "j1" });
    const job = { id: "j1", shot_id: "B01-01", kind: "image", state: "failed", output: "generations/B01-01.png", provider_job_id: "inline-x.png", created: 5 };
    render(<BrollSheet dir="d" duration={60} time={10} onClose={() => {}} jobs={[job as never]} />);
    expect(await screen.findByAltText("Picture for Rain on glass")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Make the/ })).toBeNull();                  // already made: never offered (and billed) again
    fireEvent.click(screen.getByRole("button", { name: "Check again (no charge)" }));
    await waitFor(() => expect(resolveJob).toHaveBeenCalledWith("d", "j1", "recheck"));
    expect(queueRender).not.toHaveBeenCalled();
  });
  it("a chosen picture becomes the keyframe first, and the video is sent only after the price sheet is confirmed", async () => {
    library.mockResolvedValue({});
    const job = { id: "j1", shot_id: "B01-01", kind: "image", state: "ready", output: "generations/B01-01.png", created: 5 };
    render(<BrollSheet dir="d" duration={60} time={10} onClose={() => {}} jobs={[job as never]} />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Make a video of Rain on glass" }));
    fireEvent.click(await screen.findByRole("button", { name: /Make 1 video/ }));
    expect(queueRender).not.toHaveBeenCalled();
    expect(library).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByText("Yes, send"));
    await waitFor(() => expect(queueRender).toHaveBeenCalled());
    expect(library).toHaveBeenCalledWith("d", "choose_keyframe", { shot: "B01-01", job: "j1" });
    expect(queueRender.mock.calls[0].slice(0, 3)).toEqual(["d", ["B01-01"], "fal"]);
    expect(queueRender.mock.calls[0][6]).toBe("video");
  });
});
