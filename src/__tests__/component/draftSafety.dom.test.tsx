// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(async () => null) }));

import { AssetStudio } from "../../AssetStudio";
import { VoicesSheet } from "../../Voices";
import { Dialog } from "../../ask";

const library = { items: ["Ada", "Bob"].map((name) => ({ id: name, kind: "character", name, files: [] })), assign: { project: [], scenes: {}, shots: {} } };
const voices = { lines: [{ index: 0, text: "Hello", section: "Intro", start: 0, end: 2, singers: [] as string[], mode: "" }], cast: ["Ada", "Bob"], modes: ["spoken"], has_vocals: true };

beforeEach(() => {
  fake.reset(); localStorage.clear();
  fake.on("library", (a) => a?.action === "thumbs" ? {} : library);
  fake.on("storyboard", () => ({ shots: [] }));
  fake.on("refgen", () => ({ candidates: [] }));
  fake.on("singers", (a) => a?.action === "peaks" ? null : voices);
});
afterEach(cleanup);

it("a confirmation ignores the Escape already handled by the sheet that opened it", () => {
  const done = vi.fn();
  render(<Dialog message="Discard unsaved changes?" ok="Discard" danger done={done} />);
  const openingKey = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  openingKey.preventDefault();
  window.dispatchEvent(openingKey);
  expect(done).not.toHaveBeenCalled();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(done).toHaveBeenCalledWith(false);
});

async function shapeDraft(onClose = vi.fn()) {
  render(<AssetStudio dir="/p" scenes={[]} onClose={onClose} onChanged={() => {}} />);
  await userEvent.click(await screen.findByRole("tab", { name: "Proportions" }));
  const notes = screen.getByRole("textbox", { name: "Anything else about the shape" });
  await userEvent.type(notes, "Long silhouette");
  return notes;
}

it("keeps proportions when cancelling navigation, and requires discard before changing character", async () => {
  const notes = await shapeDraft();
  await userEvent.click(screen.getByRole("tab", { name: "Overview" }));
  expect(screen.getByRole("alertdialog", { name: "Discard unsaved proportions?" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(notes).toHaveValue("Long silhouette");
  await userEvent.click(within(screen.getByRole("navigation", { name: "Assets" })).getByRole("button", { name: "Bob" }));
  await userEvent.click(screen.getByRole("button", { name: "Discard" }));
  expect(screen.getByRole("textbox", { name: "Anything else about the shape" })).toHaveValue("");
  expect(fake.called("library").some((c) => c.args?.action === "set_proportions")).toBe(false);
});

it("guards proportions on Escape and close without discarding the draft", async () => {
  const onClose = vi.fn();
  const notes = await shapeDraft(onClose);
  fireEvent.keyDown(document, { key: "Escape" });
  await screen.findByRole("alertdialog");
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onClose).not.toHaveBeenCalled(); expect(notes).toHaveValue("Long silhouette");
  await userEvent.click(screen.getByRole("button", { name: "Close" }));
  await userEvent.click(screen.getByRole("button", { name: "Discard" }));
  expect(onClose).toHaveBeenCalledOnce();
});

it("freezes proportions while saving, blocks navigation, then allows leaving after success", async () => {
  let finish!: (value: typeof library) => void;
  const saved = new Promise<typeof library>((resolve) => { finish = resolve; });
  fake.on("library", (a) => a?.action === "set_proportions" ? saved : a?.action === "thumbs" ? {} : library);
  const notes = await shapeDraft();
  await userEvent.click(screen.getByRole("button", { name: "Save proportions" }));
  expect(notes).toBeDisabled();
  await userEvent.click(screen.getByRole("tab", { name: "Overview" }));
  expect(notes).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await act(async () => { finish(library); await saved; });
  await waitFor(() => expect(notes).toBeEnabled());
  await userEvent.click(screen.getByRole("tab", { name: "Overview" }));
  expect(screen.queryByRole("textbox", { name: "Anything else about the shape" })).toBeNull();
});

async function voiceDraft(onClose = vi.fn()) {
  render(<VoicesSheet dir="/p" onClose={onClose} />);
  const performer = await screen.findByLabelText("Who voices line 1");
  await userEvent.selectOptions(performer, "Ada");
  return performer;
}

it("guards unsaved voice assignments on Escape, backdrop and Close", async () => {
  const onClose = vi.fn();
  const performer = await voiceDraft(onClose);
  fireEvent.keyDown(document, { key: "Escape" });
  await screen.findByRole("alertdialog", { name: "Discard unsaved voice assignments?" });
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(performer).toHaveValue("Ada"); expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("dialog", { name: "Voices" }).parentElement!);
  await screen.findByRole("alertdialog");
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await userEvent.click(screen.getAllByRole("button", { name: "Close" })[0]);
  await userEvent.click(screen.getByRole("button", { name: "Discard" }));
  expect(onClose).toHaveBeenCalledOnce();
  expect(fake.called("singers").some((c) => c.args?.action === "set")).toBe(false);
});

it("cannot edit or dismiss voice assignments during a delayed save", async () => {
  let finish!: (value: typeof voices) => void;
  const saved = new Promise<typeof voices>((resolve) => { finish = resolve; });
  fake.on("singers", (a) => a?.action === "set" ? saved : a?.action === "peaks" ? null : voices);
  const onClose = vi.fn();
  const performer = await voiceDraft(onClose);
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(performer).toBeDisabled();
  expect(screen.getByLabelText("How line 1 is voiced")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Suggest from the audio" })).toBeDisabled();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => { finish({ ...voices, lines: [{ ...voices.lines[0], singers: ["Ada"] }] }); await saved; });
  await waitFor(() => expect(performer).toBeEnabled());
  expect(performer).toHaveValue("Ada");
  await userEvent.click(screen.getAllByRole("button", { name: "Close" })[0]);
  expect(onClose).toHaveBeenCalledOnce();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it("keeps voice drafts after a failed save", async () => {
  fake.on("singers", (a) => { if (a?.action === "set") throw new Error("Disk full"); return a?.action === "peaks" ? null : voices; });
  const performer = await voiceDraft();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByRole("alert");
  expect(performer).toHaveValue("Ada"); expect(performer).toBeEnabled();
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
});
