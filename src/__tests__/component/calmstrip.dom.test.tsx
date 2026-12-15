// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }) }));

import { GoldenStrip } from "../../GoldenStrip";

const input = { hasSong: true, shots: [{ id: "a" }, { id: "b" }], keyframes: { a: "k" }, videoReady: new Set<string>(), pending: 0, people: { total: 1, withPicture: 1 }, exported: false };
beforeEach(() => localStorage.clear());
afterEach(cleanup);

it("shows one line by default, goes to the next step in one click, and opens every step on request, remembered", async () => {
  const go = vi.fn();
  const view = render(<GoldenStrip calm input={input} onGo={go} />);
  expect(screen.getByRole("button", { name: /Stage/ })).toHaveTextContent("Keyframes 1/2");
  expect(screen.queryByRole("button", { name: /Plan/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /Next: keyframes/ }));
  expect(go).toHaveBeenCalledWith("keyframes");
  await userEvent.click(screen.getByRole("button", { name: /Stage/ }));
  expect(screen.getByRole("button", { name: /Plan/ })).toBeInTheDocument();
  view.unmount();
  render(<GoldenStrip calm input={input} onGo={go} />);   // remembered
  expect(screen.getByRole("button", { name: /Plan/ })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Hide the steps" }));
  expect(screen.getByRole("button", { name: /Stage/ })).toBeInTheDocument();
});

it("shows every step as before when it is not asked to be calm", () => {
  render(<GoldenStrip input={input} onGo={() => {}} />);
  expect(screen.getByRole("button", { name: /Video/ })).toBeInTheDocument();
});
