// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

const state = { revision: 0, cuts: [{ left: "A", right: "B", at: 2, left_s: 2, right_s: 2 }], shots: [{ id: "A", start: 0, end: 2, scene: 1 }], recipes: {}, grid: [], history: [], can_undo: false, can_redo: false,
  snap_s: 0.25, min_shot_s: 0.5, total_s: 4, takes: { A: [{ id: "one", model: "m1", created: 1, output: "generations/one.mp4", in_use: false }, { id: "two", model: "m2", created: 2, output: "generations/two.mp4", in_use: true }] } };

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn((cmd: string, args: { action: string }) => Promise.resolve(cmd === "library" && args.action === "thumbs" ? { "generations/one.mp4": "thumbnails/1.jpg", "generations/two.mp4": null } : state)),
  convertFileSrc: (p: string) => p,
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

import { EditCutsSheet } from "../EditCuts";

afterEach(cleanup);

test("each take shows its still, the one in use is named, and the first ticked is the base", async () => {
  const { container } = render(<EditCutsSheet dir="C:/p" onClose={() => {}} />);
  fireEvent.click(await screen.findByText("Cut on the beat"));
  await waitFor(() => expect(container.querySelector(".ec-still img")?.getAttribute("src")).toBe("C:/p/thumbnails/1.jpg"));
  expect(container.querySelectorAll(".ec-still img")).toHaveLength(1);
  expect(screen.getByText(/Take 2 · in use/)).toBeTruthy();
  fireEvent.click(screen.getByLabelText(/Take 2/));
  expect(screen.getByText("The base: its sound and length")).toBeTruthy();
  expect(container.querySelector(".ec-still b")?.textContent).toBe("1");
});
