// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));
const answer = vi.fn(async (_m: string) => true);
vi.mock("../../ask", () => ({ ask: (m: string) => answer(m) }));

import { RestyleCard, confirmText, priceLine, restylable } from "../../RestyleCard";
import type { Job } from "../../api";
import { fake } from "./backend";

const job = (o: Partial<Job> = {}): Job => ({ id: "t1", shot_id: "S01-01", plan: "production", provider: "kie", model: "m", state: "ready", output: "generations/a.mp4", error: null, cost: null, created: 1, updated: 2, attempts: 1,
  shot_start: 0, shot_end: 6, overrides: {}, provider_job_id: "x", ...o } as Job);
const row = (resolution: string, usd: number, max_usd = usd) => ({ resolution, usd, max_usd, basis: "list price" });
const OPTS = { job: "t1", shot: "S01-01", take_seconds: 6, seconds: 5, prompt: "Redraw this footage in this look: Anime.",
  models: [{ model: "kling-3.0-omni/transformation", label: "Kling 3.0 Omni", strength: "Holds motion", min_s: 3, max_s: 15.5, why_not: null, resolutions: [row("720p", 0.57, 1.14), row("1080p", 0.76, 1.51)] },
           { model: "happywan/video", label: "HappyWan (edit)", strength: "Longer clips", min_s: 2, max_s: 45, why_not: null, resolutions: [row("480P", 0.5), row("720P", 1)] }] };
let sent: { action: string; data: Record<string, unknown> }[] = [];
beforeEach(() => {
  localStorage.clear(); fake.reset(); sent = []; answer.mockClear(); answer.mockResolvedValue(true);
  fake.on("spend_plan", () => ({ provider: "kie", kind: "video", shots: ["S01-01"], free: false }));
  fake.on("confirm_spend", () => "restyle-token");
  fake.on("restyle", (args) => {
    const a = args as { action: string; data: Record<string, unknown> };
    sent.push({ action: a.action, data: a.data });
    return a.action === "options" ? OPTS : { jobs: [job({ id: "n1", state: "queued", output: null })] };
  });
});
afterEach(cleanup);

describe("Restyle this take", () => {
  it("shows nothing until the shot has a finished video take", () => {
    expect(restylable([job({ state: "failed" }), job({ output: null }), job({ kind: "image" })], "S01-01")).toBeUndefined();
    expect(restylable([job({ id: "old", updated: 1 }), job({ id: "new", updated: 9 })], "S01-01")?.id).toBe("new");
    const { container } = render(<RestyleCard dir="/p" shot="S01-01" jobs={[job({ state: "failed" })]} onQueued={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
  it("says the price in words, and 'at most' only when the list leaves the top end open", () => {
    expect(priceLine({ usd: 1, max_usd: 1 })).toBe("about $1.00");
    expect(priceLine({ usd: 0.57, max_usd: 1.14 })).toBe("about $0.57, at most $1.14");
    expect(confirmText("S01-01", { label: "Kling 3.0 Omni" }, row("720p", 0.57, 1.14) as never, 5)).toMatch(/original take stays exactly as it is[\s\S]*Send it\?/);
  });
  it("looking is free; nothing is queued until the price has been confirmed", async () => {
    const u = userEvent.setup();
    render(<RestyleCard dir="/p" shot="S01-01" jobs={[job()]} onQueued={() => {}} />);
    await u.click(screen.getByRole("button", { name: "Restyle this take…" }));
    expect(await screen.findByText(/about \$0\.57, at most \$1\.14/)).toBeInTheDocument();
    expect(sent.map((s) => s.action)).toEqual(["options"]);
    answer.mockResolvedValueOnce(false);
    await u.click(screen.getByRole("button", { name: "Restyle…" }));
    expect(answer).toHaveBeenCalledOnce();
    expect(sent.some((s) => s.action === "queue")).toBe(false);
  });
  it("sends the chosen model, size, seconds and words, then tells the parent about the new take", async () => {
    const u = userEvent.setup();
    const queued = vi.fn();
    render(<RestyleCard dir="/p" shot="S01-01" jobs={[job()]} onQueued={queued} />);
    await u.click(screen.getByRole("button", { name: "Restyle this take…" }));
    await screen.findByText(/about \$0\.57/);
    await u.click(screen.getByRole("radio", { name: /HappyWan/ }));
    await u.selectOptions(screen.getByLabelText("Size"), "720P");
    await u.click(screen.getByRole("button", { name: "Restyle…" }));
    expect(answer.mock.calls[0][0]).toMatch(/HappyWan \(edit\) at 720P[\s\S]*\$1\.00/);
    expect(sent.find((s) => s.action === "queue")?.data).toEqual({ job: "t1", model: "happywan/video", resolution: "720P", prompt: OPTS.prompt, seconds: 5 });
    expect(fake.called("confirm_spend")[0].args).toEqual({ dir: "/p", shots: ["S01-01"], provider: "kie", kind: "video" });
    expect(fake.called("restyle").find((c) => c.args?.action === "queue")?.args).toMatchObject({ spendToken: "restyle-token" });
    expect(queued).toHaveBeenCalledWith([expect.objectContaining({ id: "n1" })]);
    expect(await screen.findByRole("status")).toHaveTextContent("appears beside the original");
  });
  it("a model that cannot take this much footage cannot be chosen", async () => {
    const u = userEvent.setup();
    fake.on("restyle", () => ({ ...OPTS, models: [{ ...OPTS.models[0], why_not: "Kling 3.0 Omni needs at least 3 s of footage." }, OPTS.models[1]] }));
    render(<RestyleCard dir="/p" shot="S01-01" jobs={[job()]} onQueued={() => {}} />);
    await u.click(screen.getByRole("button", { name: "Restyle this take…" }));
    expect(await screen.findByRole("radio", { name: /Kling/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /HappyWan/ })).toBeChecked();
  });
});
