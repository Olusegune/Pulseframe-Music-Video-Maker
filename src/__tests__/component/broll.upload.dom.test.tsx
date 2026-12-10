// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ timeline: vi.fn(), media: vi.fn(() => Promise.resolve({})), queue: vi.fn(() => Promise.resolve([])), pick: vi.fn() }));
const STATE = { tracks: [{ id: "T2", name: "B-roll", role: "broll", order: 1, visible: true, audio: { mute: true } }], can_undo: false,
  sources: [{ id: "B01-01", name: "Rain", seconds: 4, used: true }], clips: [{ id: "C0001", track: "T2", source: "B01-01", at_s: 3, seconds: 4, name_of_source: "Rain", take: "none", source_missing: false }] };
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: calls.pick }));
vi.mock("../../api", () => ({
  api: {
    timeline: (_d: string, a: string, data?: unknown) => { calls.timeline(a, data); return Promise.resolve(a === "state" ? STATE : a === "add_source" ? { source: "B02-01" } : { clip: "C0002" }); },
    routing: () => Promise.resolve({ pins: { image: { provider: "kie", model: "img-a" }, video: { provider: "kie", model: "vid-a" } } }),
    renderCatalog: (provider: string, kind: string) => Promise.resolve(provider === "kie" ? [{ provider, model: `${kind}-b`, title: `Other ${kind}`, category: kind }] : []),
    media: calls.media, library: () => Promise.resolve({}), queueRender: calls.queue, mediaUrl: (p: string) => p, resolveJob: vi.fn(),
  },
  errorText: (e: unknown) => String(e),
}));
vi.mock("../../Render", () => ({ ConfirmRender: ({ onConfirm }: { onConfirm: () => void }) => <div role="dialog" aria-label="Confirm render"><button onClick={onConfirm}>Confirm</button></div> }));
import { BrollSheet } from "../../BrollSheet";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("B-roll: your own file, and your choices for what is sent", () => {
  it("puts an uploaded file on the film at the playhead without sending anything", async () => {
    calls.pick.mockResolvedValue("C:\\Pictures\\my city.png");
    render(<BrollSheet dir="d" duration={60} time={10} onClose={() => {}} />);
    await screen.findByText("Pictures", { exact: false }).catch(() => {});
    const button = await screen.findByRole("button", { name: "Upload image or video…" });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(calls.media).toHaveBeenCalledWith("d", "import", { shot: "B02-01", path: "C:\\Pictures\\my city.png" }));
    await waitFor(() => expect(calls.timeline).toHaveBeenCalledWith("place", { source: "B02-01", at: 10, seconds: 4, track: "T2" }));
    expect(calls.timeline).toHaveBeenCalledWith("add_source", { name: "my city.png", description: "my city.png", seconds: 4 });
    expect(calls.queue).not.toHaveBeenCalled();
  });

  it("does nothing when the file window is closed without a choice", async () => {
    calls.pick.mockResolvedValue(null);
    render(<BrollSheet dir="d" duration={60} time={10} onClose={() => {}} />);
    const button = await screen.findByRole("button", { name: "Upload image or video…" });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(calls.pick).toHaveBeenCalled());
    expect(calls.media).not.toHaveBeenCalled();
  });

  it("sends the motion words, the shape and the model picked here with the video", async () => {
    const job = { id: "j1", shot_id: "B01-01", kind: "image", state: "ready", output: "generations/B01-01.png", created: 5 };
    render(<BrollSheet dir="d" duration={60} time={10} onClose={() => {}} jobs={[job as never]} />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Make a video of Rain" }));
    await screen.findByRole("option", { name: "Kie: Other video" });
    fireEvent.change(screen.getByRole("combobox", { name: "Video model" }), { target: { value: "kie|video-b" } });
    fireEvent.change(screen.getByRole("textbox", { name: "How it moves (optional)" }), { target: { value: "camera pushes in" } });
    fireEvent.change(screen.getAllByRole("combobox", { name: "Shape" }).slice(-1)[0], { target: { value: "9:16" } });
    fireEvent.click(screen.getByRole("button", { name: /Make 1 video/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(calls.queue).toHaveBeenCalledWith("d", ["B01-01"], "kie", "video-b", { _aspect: "9:16" }, ["Camera and motion: camera pushes in"], "video"));
  });
});
