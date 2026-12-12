// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Finding a cutaway and laying it over the shot the sheet was opened from.
const STATE = { tracks: [{ id: "T1", name: "Main", role: "main", order: 0 }, { id: "T2", name: "B-roll", role: "broll", order: 1, visible: true }], can_undo: false,
  sources: [{ id: "B01-01", name: "Rain", seconds: 4, used: true, file: null }, { id: "B08-01", name: "Faces become one string", seconds: 5, used: false, file: "generations/B08-01.mp4" }],
  clips: [{ id: "C0001", track: "T2", source: "B01-01", at_s: 3, seconds: 4, name_of_source: "Rain", take: "none", source_missing: false }] };
const timeline = vi.fn((_d: string, a: string, _data?: unknown) => Promise.resolve(a === "state" ? STATE : { clip: "C0002" }));
vi.mock("../../api", () => ({
  api: {
    timeline: (d: string, a: string, data?: unknown) => timeline(d, a, data), routing: () => Promise.resolve({}), mediaUrl: (p: string) => p, queueRender: vi.fn(), resolveJob: vi.fn(),
  },
  errorText: (e: unknown) => String(e),
}));
import { BrollSheet } from "../../BrollSheet";

afterEach(() => { cleanup(); timeline.mockClear(); });
const job = { id: "j1", shot_id: "B01-01", kind: "image", state: "ready", output: "generations/B01-01.png", created: 5 };

describe("finding and placing a cutaway", () => {
  it("lists a rendered video that is not on the film yet, videos first, and can play it", async () => {
    render(<BrollSheet dir="d" duration={60} time={10} onClose={() => {}} jobs={[job as never]} />);
    expect(await screen.findByLabelText("Video of Faces become one string")).toBeTruthy();
    expect(screen.getByText("Not on the film yet")).toBeTruthy();
    expect([...document.querySelectorAll(".br-pic b")].map((b) => b.textContent)).toEqual(["Faces become one string", "Rain"]);
    expect(screen.queryByRole("region", { name: "Not placed yet" })).toBeNull();
  });
  it("narrows the list by name", async () => {
    render(<BrollSheet dir="d" duration={60} time={10} onClose={() => {}} jobs={[job as never]} />);
    fireEvent.change(await screen.findByRole("searchbox", { name: "Find a cutaway" }), { target: { value: "faces" } });
    expect(screen.queryByAltText("Picture for Rain")).toBeNull();
    expect(screen.getByLabelText("Video of Faces become one string")).toBeTruthy();
  });
  it("opened from a shot, places over that shot even when the playhead is elsewhere", async () => {
    render(<BrollSheet dir="d" duration={60} time={10} over={{ id: "S28-02", start: 30, end: 33 }} onClose={() => {}} jobs={[job as never]} />);
    expect(await screen.findByText(/Adding over shot/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Put on the film at 0:30.0" })[0]);
    await waitFor(() => expect(timeline).toHaveBeenCalledWith("d", "place", { source: "B08-01", at: 30, seconds: 3, track: "T2" }));
  });
  it("lets one clip keep its own colours", async () => {
    render(<BrollSheet dir="d" duration={60} time={10} onClose={() => {}} jobs={[job as never]} />);
    fireEvent.click(await screen.findByRole("button", { name: /Rain.*0:03/ }));
    const box = screen.getByRole("checkbox", { name: "Use the film's colour grade" }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    await waitFor(() => expect(timeline).toHaveBeenCalledWith("d", "set_clip", { clip: "C0001", graded: false }));
  });
});
