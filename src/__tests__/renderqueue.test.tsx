import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

import type { Job } from "../api";
import { batchOutcome, batchProgress, stalledFor, STALL_S, fmtDuration, phaseOf, queueSentence, queueSummary, rowFor, typicalSeconds } from "../queueMath";
import { QueueBanner, QueueChip, RenderProgress, RenderQueueSheet } from "../RenderQueue";

const NOW = 10_000;
const job = (id: string, over: Partial<Job> = {}): Job => ({ id, shot_id: "S01-01", plan: "production", provider: "kie", model: "bytedance/seedance-2", state: "queued", kind: "video", overrides: {},
  provider_job_id: null, output: null, error: null, cost: null, created: NOW - 500, updated: NOW - 500, attempts: 0, shot_start: 0, shot_end: 4, ...over });
const done = (id: string, secs: number, over: Partial<Job> = {}) => job(id, { state: "ready", output: id + ".mp4", submitted: NOW - 1000, updated: NOW - 1000 + secs, ...over });
const rendering = (id: string, started: number, over: Partial<Job> = {}) => job(id, { state: "submitted", submitted: NOW - started, updated: NOW - 2, ...over });

describe("how long a model usually takes here", () => {
  it("is the middle of its finished takes, per model and per kind", () => {
    expect(typicalSeconds("bytedance/seedance-2", "video", [done("a", 60), done("b", 100), done("c", 80)])).toBe(80);
    expect(typicalSeconds("bytedance/seedance-2", "video", [done("a", 60), done("b", 100)])).toBe(80);
    expect(typicalSeconds("bytedance/seedance-2", "video", [done("a", 60, { model: "other" })])).toBeNull();
    expect(typicalSeconds("bytedance/seedance-2", "image", [done("a", 60)])).toBeNull();
  });
  it("ignores absurd or unrecorded durations", () => {
    expect(typicalSeconds("bytedance/seedance-2", "video", [done("a", 1), done("b", 99999), job("c", { state: "ready" })])).toBeNull();
  });
});

describe("one row of the queue", () => {
  it("names the phase of every state", () => {
    expect(["queued", "submitting", "submitted", "ready", "uncertain", "failed"].map((s) => phaseOf(job("x", { state: s as Job["state"] })))).toEqual(["waiting", "sending", "rendering", "done", "check", "failed"]);
  });
  it("uses the provider's own progress when it gave one, and estimates time left from it", () => {
    const r = rowFor(rendering("r", 60, { progress: 0.5, detail: "in progress" }), [done("a", 120)], NOW);
    expect(r.fraction).toBe(0.5);
    expect(r.elapsed).toBe(60);
    expect(r.etaS).toBe(60);
    expect(r.label).toBe("Rendering · in progress");
  });
  it("falls back to elapsed over the typical time, and never claims to be finished", () => {
    const r = rowFor(rendering("r", 60), [done("a", 120)], NOW);
    expect(r.fraction).toBeCloseTo(0.5, 2);
    expect(r.etaS).toBe(60);
    expect(rowFor(rendering("r", 500), [done("a", 120)], NOW).fraction).toBe(0.95);
    expect(rowFor(rendering("r", 500), [done("a", 120)], NOW).etaS).toBe(0);
  });
  it("shows no bar or time when nothing is known yet", () => {
    const r = rowFor(rendering("r", 30), [], NOW);
    expect(r.fraction).toBeNull();
    expect(r.etaS).toBeNull();
    expect(r.elapsed).toBe(30);
  });
});

describe("the queue as a whole", () => {
  const jobs = [done("d1", 100), rendering("r1", 20), rendering("r2", 40, { shot_id: "S01-02" }), job("w1", { shot_id: "S01-03", estimate_usd: 1.2 }), job("w2", { shot_id: "S01-04", estimate_usd: 0.8, created: NOW - 400 }),
    job("f1", { state: "failed", updated: NOW - 60, error: "x" }), job("gone", { state: "dismissed" }), done("old", 90, { updated: NOW - 5000 })];
  const q = queueSummary(jobs, NOW);
  it("counts what is rendering, waiting and finished lately, and leaves out dismissed and old takes", () => {
    expect(q.rendering).toBe(2);
    expect(q.waiting).toBe(2);
    expect(q.active).toBe(4);
    expect(q.failed.map((r) => r.job.id)).toEqual(["f1"]);
    expect(q.done.every((r) => NOW - r.job.updated <= 900)).toBe(true);
    expect(q.rows.some((r) => r.job.id === "gone")).toBe(false);
  });
  it("lists what is rendering first, then waiting in the order they were queued", () => {
    expect(q.rows.map((r) => r.job.id).slice(2)).toEqual(["w1", "w2"]);
    expect(q.rows.slice(0, 2).every((r) => r.phase === "rendering")).toBe(true);
  });
  it("adds up what is in flight and gives a time left only when every row can be estimated", () => {
    expect(q.estUsd).toBe(2);
    expect(q.etaS).not.toBeNull();
    expect(queueSummary([rendering("r", 10)], NOW).etaS).toBeNull();
  });
  it("says it in one sentence, or nothing when idle", () => {
    expect(queueSentence(q)).toMatch(/^2 rendering · 2 waiting · about /);
    expect(queueSentence(queueSummary([done("a", 10)], NOW))).toBe("");
  });
});

describe("durations and batch outcomes", () => {
  it("reads naturally", () => {
    expect([5, 59.6, 60, 95, 3600, 4500].map(fmtDuration)).toEqual(["5 s", "1 min", "1 min", "1 min 35 s", "1 h 0 min", "1 h 15 min"]);
  });
  it("counts ready and failed since the batch began, and ignores older or dismissed ones", () => {
    const o = batchOutcome([done("a", 10, { updated: NOW }), done("b", 10, { updated: NOW - 2000 }), job("c", { state: "failed", updated: NOW }), job("d", { state: "dismissed", updated: NOW })], NOW - 100);
    expect(o).toEqual({ ready: 1, failed: 1, text: "Renders finished: 1 ready, 1 failed." });
    expect(batchOutcome([], 0).text).toBe("Renders finished.");
  });
});

describe("what the screen shows", () => {
  const live = queueSummary([rendering("r", 20), job("w", { shot_id: "S01-02" })], NOW);
  it("the chip appears only while something is rendering, with an accessible name", () => {
    expect(renderToStaticMarkup(<QueueChip q={queueSummary([], NOW)} onOpen={() => {}} />)).toBe("");
    const html = renderToStaticMarkup(<QueueChip q={live} onOpen={() => {}} />);
    expect(html).toContain("1 rendering · 1 waiting");
    expect(html).toContain('aria-label="Render queue:');
  });
  it("the Review banner says new takes will appear and offers the queue", () => {
    expect(renderToStaticMarkup(<QueueBanner q={queueSummary([], NOW)} onOpen={() => {}} />)).toBe("");
    const html = renderToStaticMarkup(<QueueBanner q={live} onOpen={() => {}} />);
    expect(html).toContain("2 still rendering");
    expect(html).toContain("See progress");
  });
  it("the queue sheet lists rows with progress bars, cancel only for waiting ones, and retry only for failed ones", () => {
    const jobs = [rendering("r", 20, { progress: 0.4 }), job("w", { shot_id: "S01-02" }), job("f", { shot_id: "S01-03", state: "failed", error: "Prompt was flagged", updated: Math.floor(Date.now() / 1000) })];
    const html = renderToStaticMarkup(<RenderQueueSheet dir="d" jobs={jobs.map((j) => ({ ...j, updated: Math.floor(Date.now() / 1000) }))} shots={[]} onJob={() => {}} onShow={() => {}} onReview={() => {}} onClose={() => {}} />);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="40"');
    expect((html.match(/Cancel \(not sent yet/g) ?? []).length).toBe(1);
    expect((html.match(/Try again/g) ?? []).length).toBe(1);
    expect(html).toContain("Prompt was flagged");
  });
  it("an empty queue says so", () => {
    expect(renderToStaticMarkup(<RenderQueueSheet dir="d" jobs={[]} shots={[]} onJob={() => {}} onShow={() => {}} onReview={() => {}} onClose={() => {}} />)).toContain("Nothing is rendering right now.");
  });
});

describe("a long queue shows that it is moving, and says when it is not", () => {
  const waiting = (id: string, age: number) => job(id, { state: "queued", created: NOW - age, updated: NOW - age });
  it("counts the batch: what finished of everything queued lately", () => {
    const q = queueSummary([job("a", { state: "ready", updated: NOW - 60 }), job("b", { state: "failed", updated: NOW - 30 }), waiting("c", 100), job("d", { state: "submitted", submitted: NOW - 20, updated: NOW - 5 })], NOW);
    expect(batchProgress(q, NOW)).toEqual({ finished: 2, total: 4, fraction: 0.5, making: 1 });
  });
  it("an old failure is not part of today's batch", () => {
    const q = queueSummary([job("a", { state: "failed", updated: NOW - 5000 }), waiting("c", 10)], NOW);
    expect(batchProgress(q, NOW)).toMatchObject({ finished: 0, total: 1 });
  });
  it("says nothing has started once renders have only waited for two minutes, and not before", () => {
    expect(stalledFor(queueSummary([waiting("a", STALL_S - 1)], NOW), NOW)).toBeNull();
    expect(stalledFor(queueSummary([waiting("a", 900), waiting("b", 100)], NOW), NOW)).toBe(900);
  });
  it("says nothing while something is being made", () => {
    expect(stalledFor(queueSummary([waiting("a", 900), job("b", { state: "submitted", submitted: NOW - 20, updated: NOW - 5 })], NOW), NOW)).toBeNull();
    expect(stalledFor(queueSummary([], NOW), NOW)).toBeNull();
  });
  it("the sheet offers Start rendering, tells the person nothing was billed, and shows the bar", () => {
    const html = renderToStaticMarkup(<RenderQueueSheet dir="/p" jobs={[waiting("a", 900)]} shots={[]} onJob={() => {}} onShow={() => {}} onReview={() => {}} onClose={() => {}} />);
    expect(html).toContain("Start rendering");
    expect(html).toContain("nothing has been billed");
    expect(html).toContain("0 of 1 finished");
  });
});

describe("a render that takes a while says how long, and compares like with like", () => {
  const done = (id: string, secs: number, over: Partial<Job> = {}) => job(id, { state: "ready", submitted: 1000, updated: 1000 + secs, ...over });
  it("a start-and-end video is timed against start-and-end videos, not against quick ones", () => {
    const jobs = [done("a", 150), done("b", 160), done("c", 170), done("d", 480, { end_frame: "x.png" }), done("e", 500, { end_frame: "x.png" })];
    expect(typicalSeconds("bytedance/seedance-2", "video", jobs)).toBe(170);               // all together
    expect(typicalSeconds("bytedance/seedance-2", "video", jobs, true)).toBe(490);         // with an end frame
    expect(typicalSeconds("bytedance/seedance-2", "video", jobs, false)).toBe(160);        // without
    expect(typicalSeconds("bytedance/seedance-2", "video", [done("a", 150)], true)).toBe(150);   // nothing to compare with: what there is
  });
  it("says where it is: waiting in the provider's queue or being made", () => {
    expect(rowFor(job("w", { state: "submitted", submitted: NOW - 30, updated: NOW - 5, detail: "waiting" }), [], NOW).label).toBe("Rendering · in the provider's queue");
    expect(rowFor(job("g", { state: "submitted", submitted: NOW - 30, updated: NOW - 5, detail: "generating" }), [], NOW).label).toBe("Rendering · being generated");
  });
  it("the Video tab shows time so far, the usual time, and that leaving is fine", () => {
    const running = job("r", { state: "submitted", submitted: NOW - 200, updated: NOW - 5, detail: "waiting", end_frame: "e.png" });
    const html = renderToStaticMarkup(<RenderProgress job={running} jobs={[running, done("d", 480, { end_frame: "x.png" })]} />);
    expect(html).toContain("in the provider&#x27;s queue");
    expect(html).toContain("usually about 8 min on this model with a start and end frame");
    expect(html).toContain("take longer than ordinary ones");
    expect(html).toContain("You can leave this screen");
  });
});

describe("a render whose files are still going up says so", () => {
  const now = Math.floor(Date.now() / 1000);
  const up = (over: Partial<NonNullable<Job["sending"]>> = {}, at = NOW) => job("u", { created: at - 900, updated: at - 1, sending: { stage: "uploading", name: "take.mp4", pct: 43, since: at - 30, t: at - 2, ...over } });
  it("shows the upload, how far it is and for how long, instead of waiting", () => {
    expect(rowFor(up(), [], NOW)).toMatchObject({ phase: "sending", label: "Uploading to the provider · 43%", fraction: 0.43, elapsed: 30 });
    expect(rowFor(up({ stage: "shrinking", pct: null }), [], NOW)).toMatchObject({ label: "Making a smaller copy to send", fraction: null });
    const q = queueSummary([up()], NOW);
    expect(queueSentence(q)).toMatch(/^1 uploading/);
    expect(stalledFor(q, NOW)).toBeNull();
  });
  it("goes back to waiting, and says nothing has been sent, once the heartbeat stops", () => {
    const q = queueSummary([up({ t: NOW - 120 })], NOW);
    expect(q.rows[0].phase).toBe("waiting");
    expect(stalledFor(q, NOW)).toBe(900);
  });
  it("can still be cancelled while uploading", () => {
    const html = renderToStaticMarkup(<RenderQueueSheet dir="d" jobs={[up({}, now)]} shots={[]} onJob={() => {}} onShow={() => {}} onReview={() => {}} onClose={() => {}} />);
    expect(html).toContain("Uploading to the provider");
    expect(html).toContain("Cancel (not sent yet, nothing billed)");
    expect(html).not.toContain("Start rendering");
  });
});
