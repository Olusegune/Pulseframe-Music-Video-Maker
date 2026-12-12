// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// The real price sheet (ConfirmRender) inside the B-roll sheet: the video price sheet must actually open.
const STATE = { tracks: [{ id: "T1", name: "Main", role: "main", order: 0 }, { id: "T2", name: "B-roll", role: "broll", order: 1, visible: true, audio: { mute: true } }], can_undo: false,
  sources: [{ id: "B01-01", name: "Rain", seconds: 4, used: true }], clips: [{ id: "C0001", track: "T2", source: "B01-01", at_s: 3, seconds: 4, name_of_source: "Rain", take: "none", source_missing: false }] };
vi.mock("../../api", () => ({
  api: {
    timeline: (_d: string, a: string) => Promise.resolve(a === "state" ? STATE : { ok: true }),
    routing: () => Promise.resolve({ image: { provider: "google", model: "nb3" }, pins: { video: { provider: "fal", model: "alibaba/happy-wan/reference-to-video" } } }),
    renderEstimate: () => Promise.resolve({ usd: null, basis: "Price not published for this model.", unheard_shots: [], native_blocked: [] }),
    checkup: () => Promise.resolve({ items: [] }),
    keyframeCheck: () => Promise.resolve({ findings: [], ok: true }),
    mediaUrl: (p: string) => p, library: () => Promise.resolve({}), queueRender: vi.fn(), resolveJob: vi.fn(),
  },
  errorText: (e: unknown) => String(e),
}));
import { BrollSheet } from "../../BrollSheet";

afterEach(cleanup);

describe("B-roll sheet with the real price sheet", () => {
  it("opens the video price sheet when Make videos is pressed", async () => {
    const job = { id: "j1", shot_id: "B01-01", kind: "image", state: "ready", output: "generations/B01-01.png", created: 5 };
    render(<BrollSheet dir="d" duration={60} time={10} onClose={() => {}} jobs={[job as never]} />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Make a video of Rain" }));
    fireEvent.click(await screen.findByRole("button", { name: /Make 1 video/ }));
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Confirm render" })).toBeTruthy());
    expect(screen.getByText("Price not published")).toBeTruthy();
  });
  it("puts a picture's shot on the film at the playhead straight from the gallery", async () => {
    const job = { id: "j1", shot_id: "B01-01", kind: "image", state: "ready", output: "generations/B01-01.png", created: 5 };
    render(<BrollSheet dir="d" duration={60} time={10} onClose={() => {}} jobs={[job as never]} />);
    expect(await screen.findByRole("button", { name: /Put on the film at/ })).toBeTruthy();
  });
});
