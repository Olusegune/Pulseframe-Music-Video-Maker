// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const calls: [string, Record<string, unknown>][] = [];
const cur = { v: 1, video: "previs/S01-01/v1/video.mp4", missing: false, stills: [], assignments: [], warnings: [], width: 1280, height: 720, fps: 24, seconds: 3, camera: true };
vi.mock("../api", async (real) => {
  const actual = await real<typeof import("../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      mediaUrl: (p: string) => p,
      previs: async (_d: string, action: string, data: Record<string, unknown>) => {
        calls.push([action, data]);
        if (action === "compare") return { shot: "S01-01", version: 1, rough: cur.video, seconds: 3, review: "not run", takes: [{ id: "t", model: "happywan/video", video: "g/t.mp4", sent: null }] };
        return { shot: "S01-01", current: 1, versions: [cur], olderTakes: 0, items: [], route: action === "route" ? data.route : "planning" };
      },
    },
  };
});
import { Previs } from "../Previs";

afterEach(() => { cleanup(); calls.length = 0; });

describe("what a render is sent of the rough animation", () => {
  it("starts at planning only and saves another choice only when picked", async () => {
    render(<Previs dir="C:\p" shotId="S01-01" />);
    fireEvent.click(screen.getByText("Rough animation"));
    expect((await screen.findByRole("radio", { name: /Planning only/ }) as HTMLInputElement).checked).toBe(true);
    expect(calls.map((c) => c[0])).toEqual(["status"]);
    fireEvent.click(screen.getByRole("radio", { name: /Send the video/ }));
    expect(await screen.findByText(/may not copy it/)).toBeTruthy();
    expect(calls[1]).toEqual(["route", { shot: "S01-01", route: "video" }]);
  });

  it("compares side by side and says no check was run", async () => {
    render(<Previs dir="C:\p" shotId="S01-01" />);
    fireEvent.click(screen.getByText("Rough animation"));
    fireEvent.click(await screen.findByRole("button", { name: "Compare with a take" }));
    expect(await screen.findByText(/Automatic comparison: not run/)).toBeTruthy();
    expect(screen.getByText("Made without the rough animation")).toBeTruthy();
  });
});
