// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }) }));

import { CompareSlider, clipFor } from "../../CompareSlider";
import { KeyframePanel } from "../../Keyframe";
import type { Job, Shot } from "../../api";

const shot = { id: "S01-01", start: 0, end: 4 } as unknown as Shot;
const still = (id: string, out: string, created: number): Job => ({ id, shot_id: "S01-01", plan: "directed", provider: "kie", model: "kie/img", state: "ready", kind: "image", overrides: {}, provider_job_id: null,
  output: out, error: null, cost: null, created, updated: created, attempts: 1, shot_start: 0, shot_end: 4 } as unknown as Job);
const jobs = [still("new", "generations/new.png", 20), still("old", "generations/old.png", 10)];

beforeEach(() => {
  fake.reset();
  fake.on("compose", () => ({ kind: "image", auto: "", edited: "", sent: "", negative: "", chars: 0, limit: 1000, blocks: [], references: [] }));
});
afterEach(cleanup);

const panel = (approved: string | null) => render(<KeyframePanel dir="C:\\p\\Song" shot={shot} plan="directed" jobs={jobs} keys={{ openai: false, fal: false, kie: true, google: false, elevenlabs: false }}
  director={false} approved={approved} onJobs={() => {}} onApproved={() => {}} onSettings={() => {}} />);

describe("CompareSlider", () => {
  it("clips the top picture to the slider position and keeps it inside 0 to 100", () => {
    expect(clipFor(50)).toBe("inset(0 50% 0 0)");
    expect(clipFor(-5)).toBe("inset(0 100% 0 0)");
    expect(clipFor(140)).toBe("inset(0 0% 0 0)");
  });
  it("shows both pictures, is a real slider, and follows it", () => {
    render(<CompareSlider before="a.png" after="b.png" beforeLabel="In use" afterLabel="New" alt="Keyframe" />);
    expect(screen.getByAltText("Keyframe: In use")).toBeInTheDocument();
    const after = screen.getByAltText("Keyframe: New");
    const range = screen.getByRole("slider");
    expect(range).toHaveAttribute("aria-valuetext", "50 percent New, 50 percent In use");
    expect(after.style.clipPath).toBe("inset(0 50% 0 0)");
    fireEvent.change(range, { target: { value: "80" } });
    expect(after.style.clipPath).toBe("inset(0 20% 0 0)");
  });
});

describe("the keyframe viewer", () => {
  it("offers a comparison only for a version that is not the one in use, and looking changes nothing", async () => {
    const user = userEvent.setup();
    panel("project:generations/old.png");                                   // the older version is in use, and is the one showing
    expect(screen.queryByRole("button", { name: /Compare with the one in use/ })).toBeNull();
    await user.click((await screen.findAllByRole("option"))[0]);            // choose the newest version to look at
    const btn = await screen.findByRole("button", { name: /Compare with the one in use/ });
    expect(screen.queryByRole("slider")).toBeNull();
    await user.click(btn);
    expect(screen.getByRole("slider")).toBeInTheDocument();
    expect(screen.getByAltText(/This version/)).toBeInTheDocument();
    expect(screen.getByAltText(/In use/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Back to this version/ })).toHaveAttribute("aria-pressed", "true");
    expect(fake.calls.filter((c) => /^(queue_render|confirm_spend|spend_plan|set_keyframe)$/.test(c.cmd))).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: /Back to this version/ }));
    expect(screen.queryByRole("slider")).toBeNull();
  });
  it("has no comparison when the showing version is the one in use, and offers a re-render in another look", async () => {
    panel("project:generations/new.png");
    expect(await screen.findByRole("button", { name: /Re-render in another look/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Compare with the one in use/ })).toBeNull();
  });
  it("has no comparison and no re-render when nothing is in use yet", async () => {
    panel(null);
    await screen.findByAltText(/Keyframe for S01-01/);
    expect(screen.queryByRole("button", { name: /Compare with the one in use/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Re-render in another look/ })).toBeNull();
  });
});
