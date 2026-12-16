// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

import { NoticeCentre } from "../../NoticeCentre";
import { collectNotices } from "../../notices";

afterEach(cleanup);

it("lists each notice with a button that goes where it says, and changes nothing by itself", async () => {
  const go = vi.fn(); const close = vi.fn();
  const notices = collectNotices({ failed: [{ shot: "S01-01", error: "Busy." }], attention: [], keyframeFail: [], flagged: [], pendingKeyframes: 2, look: null });
  render(<NoticeCentre notices={notices} onGo={go} onClose={close} />);
  expect(screen.getByRole("dialog", { name: "Notifications" })).toBeInTheDocument();
  expect(screen.getByText("1 render failed")).toBeInTheDocument();
  expect(go).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Review and approve" }));
  expect(go).toHaveBeenCalledWith("approve");
  await userEvent.click(screen.getByRole("button", { name: "Open the render queue" }));
  expect(go).toHaveBeenCalledWith("queue");
});

it("says so when nothing needs you", () => {
  render(<NoticeCentre notices={[]} onGo={() => {}} onClose={() => {}} />);
  expect(screen.getByRole("status")).toHaveTextContent("Nothing needs you right now.");
});

it("keeps dismissed messages under Earlier and can clear them", async () => {
  const clear = vi.fn();
  render(<NoticeCentre notices={[]} earlier={[{ id: 1, title: "Direction stopped", text: "The provider was busy.", level: "error", at: Date.now() }]} onGo={() => {}} onClear={clear} onClose={() => {}} />);
  const sec = screen.getByRole("region", { name: "Earlier messages" });
  expect(sec).toHaveTextContent("Direction stopped");
  expect(sec).toHaveTextContent("The provider was busy.");
  await userEvent.click(screen.getByRole("button", { name: "Clear" }));
  expect(clear).toHaveBeenCalled();
});
