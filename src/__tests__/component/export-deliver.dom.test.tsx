// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ revealItemInDir: vi.fn(), openUrl: vi.fn() }));

import { ExportSheet } from "../../Export";
import { fake } from "./backend";

const RESULT = { path: "D:\\f\\Film.mp4", preset: "YouTube", width: 1920, height: 1080, fps: 24, duration: 180, shots: 2, rendered: 2, draft: false };
beforeEach(() => { localStorage.clear(); fake.reset(); fake.on("export_project", () => RESULT); });
afterEach(cleanup);

const open = async () => {
  render(<ExportSheet dir="/p" projectAspect="16:9" shots={2} rendered={2} title="Film" duration={180} onClose={() => {}} />);
  await userEvent.click(await screen.findByRole("tab", { name: "Deliver" }));
};

describe("Export: quality, sound and where it is going", () => {
  it("is closed and asks for nothing extra by default: the film is exported as it always was", async () => {
    render(<ExportSheet dir="/p" projectAspect="16:9" shots={2} rendered={2} title="Film" duration={180} onClose={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Export video" }));
    await screen.findByText(/Exported/);
    expect(fake.called("export_project")[0].args).toMatchObject({ preset: "youtube", quality: null, audio: null, fit: "fill" });
  });

  it("a platform picks its frame and quality, and the estimate follows", async () => {
    await open();
    await userEvent.selectOptions(screen.getByLabelText("Made for"), "tiktok");
    expect(screen.getByRole("radio", { name: /Medium/ })).toBeChecked();
    expect(screen.getByText(/H\.264 · AAC 192 kbps · \.mp4 · 1080×1920 at 24 frames a second/)).toBeInTheDocument();
    expect(screen.getByText(/Check TikTok/)).toBeInTheDocument();
  });

  it("Master with lossless sound says what it makes and sends exactly that", async () => {
    await open();
    await userEvent.click(screen.getByRole("radio", { name: /Master/ }));
    expect(screen.getByText(/ProRes 422 HQ · Lossless \(24-bit PCM\) · \.mov/)).toBeInTheDocument();
    expect(screen.getByText(/never levelled, compressed or limited/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Export video" }));
    await screen.findByText(/Exported/);
    expect(fake.called("export_project")[0].args).toMatchObject({ quality: "master", audio: null });
  });

  it("the sound is its own choice, and lossless goes in a .mov even for a small file", async () => {
    await open();
    await userEvent.click(screen.getByRole("radio", { name: /Small/ }));
    await userEvent.selectOptions(screen.getByLabelText("Sound"), "pcm24");
    expect(screen.getByText(/H\.264 · Lossless \(24-bit PCM\) · \.mov/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Export video" }));
    await screen.findByText(/Exported/);
    expect(fake.called("export_project")[0].args).toMatchObject({ quality: "small", audio: "pcm24" });
  });

  it("shows the delivery file that was made, and a failure without calling the film bad", async () => {
    fake.on("export_project", () => ({ ...RESULT, delivery: { path: "D:\\f\\Film - Master.mov", quality: "Master", same_as_film: false, audio: "Lossless (24-bit PCM)", audio_from: "the soundtrack file", container: "mov", info: { video: "prores", audio: "pcm_s24le", audio_hz: 44100, w: 1920, h: 1080, bytes: 900e6 } } }));
    await open();
    await userEvent.click(screen.getByRole("radio", { name: /Master/ }));
    await userEvent.click(screen.getByRole("button", { name: "Export video" }));
    expect(await screen.findByText(/Film - Master\.mov/)).toBeInTheDocument();
    expect(screen.getByText(/from the soundtrack file/)).toBeInTheDocument();
  });

  it("offers the crop choices only when the shape is not the project's own", async () => {
    await open();
    expect(screen.queryByRole("radiogroup", { name: "When the shape is different" })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Made for"), "reels");
    await userEvent.click(screen.getByRole("tab", { name: "Format" }));         // the crop choice sits with the shape
    await userEvent.click(screen.getByRole("radio", { name: /Keep the whole picture/ }));
    await userEvent.click(screen.getByRole("button", { name: "Export video" }));
    await screen.findByText(/Exported/);
    expect(fake.called("export_project")[0].args).toMatchObject({ preset: "vertical", fit: "blur" });
  });
});

describe("Export as a Deliver workspace", () => {
  const show = () => render(<ExportSheet dir="/p" projectAspect="16:9" shots={2} rendered={2} title="Film" duration={180} onClose={() => {}} />);

  it("has four tabs, shows one panel at a time, and always says what will be made", async () => {
    show();
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((t) => t.textContent?.replace(/\d+$/, ""))).toEqual(["Check", "Format", "Deliver", "Hand off"]);
    expect(screen.getByRole("tab", { name: "Format" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("radiogroup", { name: "Format" })).toBeInTheDocument();
    expect(screen.getByLabelText("Made for")).not.toBeVisible();                 // the Deliver panel is hidden, not shown below
    expect(screen.getByText(/YouTube.*1920×1080 · as made/)).toBeInTheDocument();
  });

  it("keeps the choice made in one tab when another is shown, and the Export button is always there", async () => {
    show();
    await userEvent.click(await screen.findByRole("tab", { name: "Deliver" }));
    await userEvent.click(screen.getByRole("radio", { name: /Master/ }));
    await userEvent.click(screen.getByRole("tab", { name: "Hand off" }));
    expect(screen.getByText(/Nothing to hand off yet/)).toBeInTheDocument();
    expect(screen.getByText(/· Master/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Export video" }));
    await screen.findByText(/Exported/);
    expect(fake.called("export_project")[0].args).toMatchObject({ quality: "master" });
  });

  it("moves to Hand off when the film is made, and the arrow keys move between tabs", async () => {
    show();
    await userEvent.click(await screen.findByRole("button", { name: "Export video" }));
    await screen.findByText(/Exported/);
    expect(screen.getByRole("tab", { name: "Hand off" })).toHaveAttribute("aria-selected", "true");
    screen.getByRole("tab", { name: "Hand off" }).focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Deliver" })).toHaveAttribute("aria-selected", "true");
  });
});
