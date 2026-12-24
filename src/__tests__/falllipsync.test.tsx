// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const calls: { cmd: string; args: Record<string, unknown> }[] = [];
let fal = true;
let queued: unknown[] = [{ id: "new" }];
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async (cmd: string, args: Record<string, unknown>) => {
    calls.push({ cmd, args });
    if (cmd === "key_status") return { fal, kie: true };
    if (cmd === "confirm_spend") return "tok";
    if (cmd === "queue_render") return queued;
    if (cmd === "render_estimate") return { usd: 0.42, basis: "per second", shots: 1, unknown: 0, usd_known: 0.42 };
    if (cmd === "resolve_job") return { id: "j1", state: "dismissed" };
    return [];
  }),
  convertFileSrc: (p: string) => p,
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import type { Job } from "../api";
import { FalLipsync, offersFal } from "../FalLipsync";

const job = (over: Partial<Job> = {}): Job => ({ id: "j1", shot_id: "S01-01", provider: "kie", model: "volcengine/video-to-video-lip-sync", kind: "lipsync", state: "failed", source_job: "take1", error_kind: "service", ...over }) as Job;
const paid = () => calls.filter((c) => c.cmd === "confirm_spend" || c.cmd === "queue_render");
const show = (j = job(), onJobs = vi.fn(), onError = vi.fn()) => { render(<FalLipsync dir="/p" job={j} onJobs={onJobs} onError={onError} />); return { onJobs, onError }; };
const open = async () => { fireEvent.click(await screen.findByRole("button", { name: "Lip-sync with fal instead" })); await screen.findByRole("button", { name: /Render .* \$0\.42/ }); };
const confirm = () => fireEvent.click(screen.getByRole("button", { name: /Render .* \$0\.42/ }));

beforeEach(() => { calls.length = 0; fal = true; queued = [{ id: "new" }]; });
afterEach(cleanup);

describe("fal as the backup for a failed Kie lip-sync", () => {
  it("is offered only for a failed Kie lip-sync that fal could help with", () => {
    expect(offersFal(job())).toBe(true);
    for (const over of [{ state: "uncertain" }, { kind: "video" }, { provider: "fal" }, { error_kind: "policy" }, { source_job: null }]) expect(offersFal(job(over as Partial<Job>))).toBe(false);
  });
  it("is hidden without a fal key", async () => {
    fal = false;
    show();
    await waitFor(() => expect(calls.some((c) => c.cmd === "key_status")).toBe(true));
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("shows the price and sends nothing until it is confirmed", async () => {
    const { onJobs } = show();
    await open();
    expect(paid()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(paid()).toEqual([]);
    expect(onJobs).not.toHaveBeenCalled();
  });
  it("on confirming, lip-syncs the same take on fal with a spend token, then clears the failed row", async () => {
    const { onJobs } = show();
    await open();
    confirm();
    await waitFor(() => expect(onJobs).toHaveBeenCalledTimes(2));
    expect(paid().map((c) => c.cmd)).toEqual(["confirm_spend", "queue_render"]);
    expect(paid()[1].args).toMatchObject({ provider: "fal", model: "fal-ai/sync-lipsync/v3", kind: "lipsync", sourceJob: "take1", shots: ["S01-01"], spendToken: "tok" });
  });
  it("keeps the failed row and says so when nothing new was queued", async () => {
    queued = [];
    const { onError } = show();
    await open();
    confirm();
    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(calls.some((c) => c.cmd === "resolve_job")).toBe(false);
  });
});
