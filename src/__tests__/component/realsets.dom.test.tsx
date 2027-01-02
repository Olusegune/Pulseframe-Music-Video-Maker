// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke: (cmd: string, args: unknown) => invoke(cmd, args), convertFileSrc: (p: string) => p }));

import { RealSets } from "../../RealSets";
import { SetViewPanel } from "../../SetViewPanel";

const SET = { id: "ws-1", name: "Living room", version: 3, locked: false, can_undo: true, can_redo: false, shots: [], events: [],
  cameras: [{ id: "c1", name: "Front", x: 0, y: 1.6, z: 0.2, yaw: 0, pitch: 0, fov: 70 }, { id: "c2", name: "From the left", x: -3, y: 1.6, z: 3, yaw: 90, pitch: -6, fov: 80 }],
  models: [{ id: "w", name: "Back wall", x: 0, y: 0, z: 6, yaw: 0, wall: true }, { id: "m1", name: "Red basket", x: 0, y: 0.8, z: 3, yaw: 0 }] };
type Args = { action: string; data: Record<string, unknown> };
const calls = (cmd: string, action: string) => invoke.mock.calls.filter(([c, a]) => c === cmd && (a as Args).action === action).map(([, a]) => (a as Args).data);

let sets: { id: string; name: string }[];
beforeEach(() => {
  sets = [{ id: "ws-1", name: "Living room" }];
  invoke.mockImplementation(async (_cmd: string, a: Args) => a.action === "list" ? { sets } : a.action === "render" ? { file: `worldlock/ws-1/views/${String(a.data.camera)}.png`, warnings: [], uncovered: 0 }
    : ["camera_set", "model_set", "event_set"].includes(a.action) ? { ...SET, version: 4, id: a.data.id ?? "new-thing" } : SET);      // as the engine does: `id` is what was saved
});
afterEach(() => { cleanup(); invoke.mockReset(); localStorage.clear(); });

describe("3D sets", () => {
  it("opens the first set and shows what each camera sees", async () => {
    render(<RealSets dir="/p" shots={["S01-01"]} onClose={() => {}} />);
    expect(await screen.findByAltText("The view from the camera")).toHaveAttribute("src", expect.stringContaining("c1.png"));
    fireEvent.click(screen.getByRole("button", { name: "From the left" }));
    await waitFor(() => expect(screen.getByAltText("The view from the camera")).toHaveAttribute("src", expect.stringContaining("c2.png")));
  });

  it("saves a camera's new height when you leave the box, and not a half-typed one", async () => {
    render(<RealSets dir="/p" shots={[]} onClose={() => {}} />);
    const height = await screen.findByLabelText("Height (m)");
    fireEvent.change(height, { target: { value: "" } }); fireEvent.blur(height);
    expect(calls("real_sets", "camera_set")).toEqual([]);
    fireEvent.change(height, { target: { value: "0.4" } });
    expect(calls("real_sets", "camera_set")).toEqual([]);
    fireEvent.blur(height);
    await waitFor(() => expect(calls("real_sets", "camera_set")).toEqual([{ set: "ws-1", id: "c1", y: 0.4 }]));
  });

  it("still works on the same set after something in it was saved", async () => {
    const patient = { timeout: 8000 };      // a busy computer may take seconds
    const ready = (el: Element) => !(el as HTMLInputElement | HTMLButtonElement).disabled;
    render(<RealSets dir="/p" shots={[]} onClose={() => {}} />);
    await waitFor(() => expect(ready(screen.getByLabelText("Height (m)"))).toBe(true), patient);
    const height = screen.getByLabelText("Height (m)");
    fireEvent.change(height, { target: { value: "0.4" } }); fireEvent.blur(height);
    await waitFor(() => expect(calls("real_sets", "camera_set").length).toBe(1), patient);
    await waitFor(() => expect(ready(screen.getByText("Undo").closest("button")!)).toBe(true), patient);
    fireEvent.click(screen.getByText("Undo"));
    await waitFor(() => expect(calls("real_sets", "undo")).toEqual([{ set: "ws-1" }]), patient);
    expect(calls("real_sets", "render").every((d) => d.set === "ws-1")).toBe(true);
  }, 30000);

  it("shows the room before anything has moved as the beginning", async () => {
    render(<RealSets dir="/p" shots={["S01-01", "S01-02"]} onClose={() => {}} />);
    await waitFor(() => expect(calls("real_sets", "render").slice(-1)[0]).toMatchObject({ shot: "S01-01" }));
  });

  it("offers furniture to move but not walls, and records a move in the story", async () => {
    render(<RealSets dir="/p" shots={["S01-01", "S01-02"]} onClose={() => {}} />);
    const pick = await screen.findByRole("combobox", { name: "Things in the room" });
    expect(within(pick).queryByText("Back wall")).toBeNull();
    fireEvent.change(pick, { target: { value: "m1" } });
    fireEvent.change(screen.getByLabelText("After shot"), { target: { value: "S01-01" } });
    fireEvent.change(screen.getByLabelText("How it is then"), { target: { value: "on the floor" } });
    fireEvent.click(screen.getByText("Save the move"));
    await waitFor(() => expect(calls("real_sets", "event_set")[0]).toMatchObject({ shot: "S01-01", model: "m1", kind: "move", state: "on the floor" }));
  });

  it("stands someone from the film in the room, sets their height and moves them in the story", async () => {
    const ada = { id: "wc-1", name: "Ada", x: 0, z: 3.6, facing: 0, height: 1.75 };
    let here: unknown[] = [];
    invoke.mockImplementation(async (_cmd: string, a: Args) => { if (a.action === "character_set") here = [{ ...ada, ...(a.data.height ? { height: a.data.height } : {}) }];
      return a.action === "list" ? { sets } : a.action === "render" ? { file: "v.png", warnings: [], uncovered: 0 } : { ...SET, cast: ["Ada", "Ben"], characters: here, ...(a.action === "character_set" ? { id: "wc-1" } : {}) }; });
    render(<RealSets dir="/p" shots={["S01-01"]} onClose={() => {}} />);
    fireEvent.change(await screen.findByRole("combobox", { name: "People in the room" }), { target: { value: "Ada" } });
    fireEvent.click(screen.getByText("Stand Ada in the room"));
    const tall = await screen.findByLabelText("How tall (m)");
    expect(calls("real_sets", "character_set")[0]).toEqual({ set: "ws-1", name: "Ada", x: 0, z: 3.6 });
    await waitFor(() => expect(tall).toBeEnabled());
    fireEvent.change(tall, { target: { value: "1.2" } }); fireEvent.blur(tall);
    await waitFor(() => expect(calls("real_sets", "character_set")[1]).toEqual({ set: "ws-1", id: "wc-1", height: 1.2 }));
    fireEvent.change(screen.getByLabelText("After shot"), { target: { value: "S01-01" } });
    await waitFor(() => expect(screen.getByText("Save the move")).toBeEnabled());
    fireEvent.click(screen.getByText("Save the move"));
    await waitFor(() => expect(calls("real_sets", "event_set")[0]).toEqual({ set: "ws-1", shot: "S01-01", character: "wc-1", kind: "move", to: { x: 0, z: 3.6, facing: 0 }, state: "" }));
    expect(calls("real_sets", "render").every((d) => d.people === true)).toBe(true);
  });

  it("gives a shot a camera", async () => {
    render(<RealSets dir="/p" shots={["S01-01"]} onClose={() => {}} />);
    fireEvent.change(await screen.findByLabelText("Camera for S01-01"), { target: { value: "c2" } });
    await waitFor(() => expect(calls("set_view", "camera")).toEqual([{ shot: "S01-01", set: "ws-1", camera: "c2" }]));
  });

  it("with no set yet, opens the room maker and draws nothing", async () => {
    sets = [];
    render(<RealSets dir="/p" shots={[]} onClose={() => {}} />);
    expect((await screen.findByText("Make a box room")).closest("details")).toHaveAttribute("open");
    expect(calls("real_sets", "render")).toEqual([]);
  });

  it("says what went wrong", async () => {
    invoke.mockRejectedValue("That folder is not a project.");
    render(<RealSets dir="/p" shots={[]} onClose={() => {}} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("That folder is not a project.");
  });
});

describe("a shot's 3D set", () => {
  const status = { film: true, on: true, changed: true, chosen: { set: "ws-1", camera: "c2" }, picture_camera: "c1", sets: [{ id: "ws-1", name: "Living room", locked: false, cameras: [{ id: "c1", name: "Front" }, { id: "c2", name: "From the left" }] }],
    view: { set: "ws-1", set_name: "Living room", camera: "c2", camera_name: "From the left", file: "cache/setviews/a.png", words: "", reason: "", other_angle: true } };

  it("shows the view, says when the picture is out of date, and can be switched off", async () => {
    invoke.mockResolvedValue(status);
    render(<SetViewPanel dir="/p" shot="S01-01" />);
    expect(await screen.findByAltText("The set from this shot's camera")).toBeInTheDocument();
    expect(screen.getByText("The set has changed since this shot's picture was made.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox"));
    await waitFor(() => expect(calls("set_view", "use")).toEqual([{ shot: "S01-01", on: false }]));
  });

  it("offers to make a set when there is none", async () => {
    invoke.mockResolvedValue({ film: true, on: true, changed: false, view: null, sets: [] });
    const opened = vi.fn();
    window.addEventListener("pf-open-sets", opened);
    render(<SetViewPanel dir="/p" shot="S01-01" />);
    fireEvent.click(await screen.findByText("Make a 3D set…"));
    expect(opened).toHaveBeenCalledOnce();
    window.removeEventListener("pf-open-sets", opened);
  });
});
