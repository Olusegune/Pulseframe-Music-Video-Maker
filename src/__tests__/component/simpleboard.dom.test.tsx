// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ library: vi.fn(() => Promise.resolve({})), queue: vi.fn(() => Promise.resolve([])), routing: vi.fn() }));
vi.mock("../../api", () => ({
  api: {
    routing: (_d: string, a: string, data?: unknown) => { calls.routing(a, data); return Promise.resolve(a === "status" ? { pins: { image: { provider: "kie", model: "img-a" }, video: { provider: "kie", model: "vid-a" } } } : {}); },
    renderCatalog: (provider: string, kind: string) => Promise.resolve(provider === "kie" ? [{ provider, model: kind === "image" ? "img-b" : "vid-b", title: `Other ${kind}`, category: kind }] : []),
    library: calls.library, queueRender: calls.queue, mediaUrl: (p: string) => p,
  },
  errorText: (e: unknown) => String(e),
  fmtTime: (s: number) => `${s}s`,
}));
vi.mock("../../Render", () => ({ ConfirmRender: ({ count, kind, onConfirm }: { count: number; kind: string; onConfirm: () => void }) => <div role="dialog" aria-label="Confirm render">{count} {kind}<button onClick={onConfirm}>Confirm</button></div> }));
import { SimpleBoard } from "../../SimpleBoard";

const shot = (id: string, start: number) => ({ id, scene: 1, number: 1, start, end: start + 4, beats: [`beat of ${id}`], source_shots: [], performers: [], framing: "", state: "", renderer: "", lyrics: ["we climb"] });
const pictureJob = { id: "j2", shot_id: "S2", kind: "image", state: "ready", output: "generations/S2.png", created: 2 };
const open = (extra = {}) => render(<SimpleBoard dir="d" shots={[shot("S1", 0), shot("S2", 4)]} jobs={[pictureJob as never]} approved={{}} onClose={() => {}} onChanged={() => {}} onQueued={() => {}}
  onStory={() => {}} onCast={() => {}} onExport={() => {}} onOpenShot={() => {}} {...extra} />);

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Simple Mode's shot cards", () => {
  it("shows a card per shot with its lyric, what we see and how far along it is", async () => {
    open();
    const one = await screen.findByRole("article", { name: "Shot S1" });
    expect(within(one).getByText("“we climb”")).toBeTruthy();
    expect((within(one).getByRole("textbox") as HTMLTextAreaElement).value).toBe("beat of S1");
    expect(within(one).getByText("No picture yet")).toBeTruthy();
    expect(within(screen.getByRole("article", { name: "Shot S2" })).getByText("Picture ready")).toBeTruthy();
  });

  it("shows a chosen picture, which the project stores with a project: prefix", async () => {
    open({ approved: { S1: "project:generations/S1.png" } });
    const one = await screen.findByRole("article", { name: "Shot S1" });
    expect(one.querySelector("img")?.getAttribute("src")).toBe("d/generations/S1.png");
  });

  it("saves new words when you leave the box, and not when nothing changed", async () => {
    open();
    const box = within(await screen.findByRole("article", { name: "Shot S1" })).getByRole("textbox");
    fireEvent.blur(box);
    expect(calls.library).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: "She flies over the city" } });
    fireEvent.blur(box);
    await waitFor(() => expect(calls.library).toHaveBeenCalledWith("d", "describe_shot", { shot: "S1", text: "She flies over the city" }));
  });

  it("asks the price before sending the missing pictures", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Make 1 picture…" }));
    expect(calls.queue).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(calls.queue).toHaveBeenCalledWith("d", ["S1"], "kie", "img-a", {}, [], "image"));
  });

  it("approves the picture on the card, then asks for its video", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Make 1 video…" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(calls.queue).toHaveBeenCalledWith("d", ["S2"], "kie", "vid-a", {}, [], "video"));
    expect(calls.library).toHaveBeenCalledWith("d", "choose_keyframe", { shot: "S2", job: "j2" });
  });

  it("offers Upscale on a card with a picture, choosing that picture first", async () => {
    const asked = vi.fn();
    const on = (e: Event) => asked((e as CustomEvent).detail);
    window.addEventListener("pf-open-upscale", on);
    open();
    const two = await screen.findByRole("article", { name: "Shot S2" });
    expect(within(screen.getByRole("article", { name: "Shot S1" })).queryByRole("button", { name: /Upscale/ })).toBeNull();
    fireEvent.click(within(two).getByRole("button", { name: "Upscale picture…" }));
    await waitFor(() => expect(asked).toHaveBeenCalledWith({ kind: "keyframe", shot: "S2" }));
    expect(calls.library).toHaveBeenCalledWith("d", "choose_keyframe", { shot: "S2", job: "j2" });
    window.removeEventListener("pf-open-upscale", on);
  });

  it("upscales the newest video of a shot", async () => {
    const asked = vi.fn();
    const on = (e: Event) => asked((e as CustomEvent).detail);
    window.addEventListener("pf-open-upscale", on);
    const video = (id: string, created: number) => ({ id, shot_id: "S2", kind: "video", state: "ready", output: `generations/${id}.mp4`, created });
    open({ jobs: [pictureJob, video("v1", 3), video("v2", 4)] });
    fireEvent.click(within(await screen.findByRole("article", { name: "Shot S2" })).getByRole("button", { name: "Upscale video…" }));
    expect(asked).toHaveBeenCalledWith({ kind: "take", shot: "S2", job: "v2" });
    window.removeEventListener("pf-open-upscale", on);
  });

  it("keeps the chosen video model for the project", async () => {
    open();
    const select = await screen.findByRole("combobox", { name: "Video" });
    await screen.findByRole("option", { name: "Kie: Other video" });
    fireEvent.change(select, { target: { value: "kie|vid-b" } });
    await waitFor(() => expect(calls.routing).toHaveBeenCalledWith("set", { pin: { kind: "video", provider: "kie", model: "vid-b" } }));
  });
});
