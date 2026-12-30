// S-01: paid work is queued only with a one-use token from the shell (confirm_spend), and only the audited screens may queue it.
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: { cmd: string; args: Record<string, unknown> }[] = [];
let plan: { provider: string; kind: string; shots: string[]; free: boolean } = { provider: "kie", kind: "image", shots: ["S01-01"], free: false };
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async (cmd: string, args: Record<string, unknown>) => { calls.push({ cmd, args }); return cmd === "confirm_spend" ? "tok-123" : cmd === "spend_plan" ? plan : []; }),
  convertFileSrc: (p: string) => p,
}));

import { api, isPaid, PAID_ACTIONS } from "../api";
import rustSource from "../../src-tauri/src/lib.rs?raw";

vi.stubGlobal("window", { dispatchEvent: () => true });   // noteChange tells the Studio about undoable compose changes

beforeEach(() => { calls.length = 0; plan = { provider: "kie", kind: "image", shots: ["S01-01"], free: false }; });

describe("the spend token", () => {
  it("queueRender gets a token for exactly the batch it queues, then queues with it", async () => {
    await api.queueRender("/p", ["S01-02", "S01-01"], "fal", "m", {}, [], "image");
    expect(calls.map((c) => c.cmd)).toEqual(["confirm_spend", "queue_render"]);
    expect(calls[0].args).toEqual({ dir: "/p", shots: ["S01-02", "S01-01"], provider: "fal", kind: "image" });
    expect(calls[1].args).toMatchObject({ dir: "/p", shots: ["S01-02", "S01-01"], provider: "fal", kind: "image", spendToken: "tok-123" });
  });

  it("every call asks again: a token is never reused, so a retry or a second lip-sync is confirmed on its own", async () => {
    await api.queueRender("/p", ["a"], "kie", "m", {});
    await api.queueRender("/p", ["a"], "kie", "m", {}, [], "lipsync", "job1");
    expect(calls.filter((c) => c.cmd === "confirm_spend")).toHaveLength(2);
    expect(calls[2].args).toMatchObject({ kind: "lipsync" });
    expect(calls[3].args).toMatchObject({ kind: "lipsync", sourceJob: "job1" });
  });

  it("does not queue when the shell refuses to confirm", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    (invoke as ReturnType<typeof vi.fn>).mockRejectedValueOnce("That isn't a PULSEFRAME project.");
    await expect(api.queueRender("/nope", ["a"], "fal", null, {})).rejects.toBeTruthy();
    expect(calls.some((c) => c.cmd === "queue_render")).toBe(false);
  });

  it("applying an agent's request carries a token; rejecting does not need one", async () => {
    await api.agent("/p", "apply", "abc", "tok-9");
    await api.agent("/p", "reject", "abc");
    expect(calls[0].args).toMatchObject({ action: "apply", id: "abc", spendToken: "tok-9" });
    expect(calls[1].args).toMatchObject({ action: "reject", spendToken: null });
  });
});

describe("the engine's own follow-up renders (retry, hand fix, keyframe remakes, Supervisor, motion take, overnight, reroute)", () => {
  const cmds = () => calls.map((c) => c.cmd);
  /** Runs `go`, then checks it asked the shell what would be queued, bound a token to exactly that, and ran the command with it. */
  const paid = async (go: () => Promise<unknown>, command: string, action: string) => {
    calls.length = 0;
    await go();
    expect(cmds()).toEqual(["spend_plan", "confirm_spend", command]);
    expect(calls[0].args).toMatchObject({ command, action, dir: "/p" });
    expect(calls[1].args).toEqual({ dir: "/p", shots: plan.shots, provider: plan.provider, kind: plan.kind });
    expect(calls[2].args).toMatchObject({ dir: "/p", spendToken: "tok-123" });
  };
  const free = async (go: () => Promise<unknown>, command: string) => {
    calls.length = 0;
    await go();
    expect(cmds()).toEqual([command]);
    expect(calls[0].args).toMatchObject({ spendToken: null });
  };

  it("each paid action gets a token for the batch the shell says it will queue", async () => {
    plan = { provider: "fal", kind: "video", shots: ["S01-01"], free: false };
    await paid(() => api.retryCheaper("/p", "retry", { job: "j1", provider: "fal", model: "m" }), "retry_cheaper", "retry");
    plan = { provider: "kie", kind: "video", shots: ["S01-01"], free: false };
    await paid(() => api.restyle("/p", "queue", { job: "j1", model: "m", resolution: "720p", prompt: "p", seconds: 5 }), "restyle", "queue");
    plan = { provider: "fal", kind: "video", shots: ["S01-01"], free: false };
    plan = { provider: "kie", kind: "image", shots: ["S02-01", "S02-01"], free: false };
    await paid(() => api.handFix("/p", "queue", { shot: "S02-01", box: [0, 0, 1, 1], variants: 2 }), "hand_fix", "queue");
    plan = { provider: "fal+kie", kind: "image", shots: ["S01-01", "S03-01"], free: false };
    await paid(() => api.keyframeSet("/p", "remake_run", {}), "keyframe_set", "remake_run");
    await paid(() => api.keyframeSet("/p", "remodel_run", { provider: "kie", model: "m" }), "keyframe_set", "remodel_run");
    plan = { provider: "fal", kind: "video", shots: ["S01-01"], free: false };
    await paid(() => api.supervisor("/p", "decide", { item: "a", action: "fix", provider: "fal", model: "m" }), "supervisor", "decide");
    await paid(() => api.supervisor("/p", "decide_many", { items: ["a", "b"], action: "regenerate", provider: "fal", model: "m" }), "supervisor", "decide_many");
    plan = { provider: "kie", kind: "video", shots: ["S01-01"], free: false };
    await paid(() => api.compose("/p", "queue_motion", { shot: "S01-01", provider: "kie", model: "m" }), "compose", "queue_motion");
    await paid(() => api.overnight("/p", "start", true), "overnight", "start");
    await paid(() => api.reroute("/p", "fal"), "budget", "reroute");
  });

  it("looking, planning and the free decisions never ask for a token", async () => {
    await free(() => api.retryCheaper("/p", "options", { job: "j1" }), "retry_cheaper");
    await free(() => api.restyle("/p", "options", { job: "j1" }), "restyle");
    await free(() => api.handFix("/p", "plan", { shot: "S1", variants: 1 }), "hand_fix");
    await free(() => api.keyframeSet("/p", "remake_plan"), "keyframe_set");
    await free(() => api.keyframeSet("/p", "swap_apply"), "keyframe_set");
    await free(() => api.supervisor("/p", "list"), "supervisor");
    await free(() => api.supervisor("/p", "decide", { item: "a", action: "accept" }), "supervisor");
    await free(() => api.compose("/p", "set_motion", { shot: "S1", note: "" }), "compose");
    await free(() => api.overnight("/p", "status"), "overnight");
  });

  it("the first overnight call (which only reports the price) carries no token; the confirmed one does", async () => {
    await api.overnight("/p", "start");
    expect(cmds()).toEqual(["overnight"]);
    expect(calls[0].args).toMatchObject({ spendToken: null });
  });

  it("free ComfyUI work is planned but never confirmed", async () => {
    plan = { provider: "comfyui", kind: "video", shots: [], free: true };
    await api.compose("/p", "queue_motion", { shot: "S1", provider: "comfyui", model: "m" });
    expect(cmds()).toEqual(["spend_plan", "compose"]);
    expect(calls[1].args).toMatchObject({ spendToken: null });
  });

  it("nothing runs when the shell cannot say what would be queued, or refuses to confirm it", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    (invoke as ReturnType<typeof vi.fn>).mockRejectedValueOnce("Nothing to plan.");
    await expect(api.keyframeSet("/p", "remake_run", {})).rejects.toBeTruthy();
    expect(cmds()).not.toContain("keyframe_set");
    calls.length = 0;
    (invoke as ReturnType<typeof vi.fn>).mockImplementationOnce(async (c: string, a: Record<string, unknown>) => { calls.push({ cmd: c, args: a }); return plan; })
      .mockRejectedValueOnce("That isn't a PULSEFRAME project.");
    await expect(api.handFix("/p", "queue", { shot: "S1" })).rejects.toBeTruthy();
    expect(cmds()).toEqual(["spend_plan"]);
  });

  it("the paid-action table here is the same as the shell's (spend_needed in lib.rs)", () => {
    const fn = rustSource.slice(rustSource.indexOf("fn spend_needed"), rustSource.indexOf("fn engine_spend_plan"));
    for (const [command, actions] of Object.entries(PAID_ACTIONS)) {
      const line = fn.split(/\r?\n/).find((l) => l.trim().startsWith(`"${command}" =>`));
      expect(line, command).toBeTruthy();
      const quoted = [...line!.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).filter((x) => x !== command).sort();
      expect(quoted, command).toEqual([...actions, ...(command === "supervisor" ? ["action", "fix", "regenerate"] : [])].sort());
    }
    expect(isPaid("supervisor", "decide", { action: "accept" })).toBe(false);
    expect(isPaid("supervisor", "decide", { action: "fix" })).toBe(true);
    expect(isPaid("compose", "state")).toBe(false);
  });
});

describe("who may queue paid work", () => {
  // Each of these shows the price (an ask(), a Sheet's Confirm, or the price beside the button) before it calls api.queueRender. A new file here needs the same, then an entry below.
  const AUDITED = ["Autopilot.tsx", "BrollSheet.tsx", "Command.tsx", "Compose.tsx", "Extend.tsx", "FalLipsync.tsx", "Frames.tsx", "Keyframe.tsx", "ModelCompare.tsx", "OneShotTest.tsx", "Render.tsx", "Review.tsx", "SelectReview.tsx", "SimpleBoard.tsx", "Studio.tsx", "Upgrade.tsx"];
  const all = import.meta.glob("../*.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
  const text = (f: string) => all[`../${f}`];
  const files = Object.keys(all).map((k) => k.slice(3)).sort();

  it("only the audited screens call api.queueRender", () => {
    const callers = files.filter((f) => /api\.queueRender\(/.test(text(f)));
    expect(callers).toEqual(AUDITED);
  });

  it("nothing but the api layer invokes queue_render, confirm_spend or a paid engine command directly", () => {
    const offenders = files.filter((f) => f !== "api.ts" && /invoke\(\s*["'](queue_render|confirm_spend|spend_plan|retry_cheaper|restyle|hand_fix|rerender|keyframe_set|supervisor|compose|overnight|budget)["']/.test(text(f)));
    expect(offenders).toEqual([]);
  });

  // The engine's follow-up renders. Each of these shows the price and asks (an `ask()`, or the Supervisor's priced sheet) before the call; a new caller needs the same, then an entry here.
  const FOLLOW_UPS: [string, RegExp, string[]][] = [
    ["restyle a take", /api\.restyle(<[^>]*>)?\(\s*dir,\s*"queue"/, ["RestyleCard.tsx"]],
    ["cheaper retry", /api\.retryCheaper(<[^>]*>)?\(\s*dir,\s*"retry"/, ["CheaperRetry.tsx"]],
    ["hand fix", /api\.handFix(<[^>]*>)?\(\s*dir,\s*"queue"/, ["HandFix.tsx"]],
    ["re-render a keyframe", /api\.rerenderQueue(<[^>]*>)?\(\s*dir/, ["RenderingShading.tsx"]],
    ["Nano Banana 3 tools", /api\.nb3(<[^>]*>)?\(\s*dir,\s*"run"/, ["Nb3Tools.tsx"]],
    ["keyframe remake / remodel", /api\.keyframeSet(<[^>]*>)?\(\s*dir,\s*"(remake_run|remodel_run)"/, ["KeyframeTools.tsx"]],
    ["Supervisor fix / regenerate", /api\.supervisor(<[\s\S]*?>)?\(\s*dir,\s*"decide(_many)?"/, ["Supervisor.tsx"]],
    ["motion take", /api\.compose(<[^>]*>)?\(\s*dir,\s*"queue_motion"/, ["Compose.tsx"]],
    ["overnight, confirmed", /api\.overnight(<[^>]*>)?\([^)]*,\s*"start",\s*true\)/, ["ShowExtras.tsx", "Studio.tsx"]],
    ["reroute", /api\.reroute\(/, ["Autopilot.tsx"]],
    ["resend a failed or uncertain render", /api\.retryRender\(/, ["retry.ts"]],
  ];
  it.each(FOLLOW_UPS)("only the audited screens run %s", (_name, re, allowed) => {
    expect(files.filter((f) => re.test(text(f)))).toEqual(allowed);
  });

  it("each of those screens asks (or shows the price in its sheet) before it runs", () => {
    for (const f of ["CheaperRetry.tsx", "RestyleCard.tsx", "HandFix.tsx", "RenderingShading.tsx", "Nb3Tools.tsx", "KeyframeTools.tsx", "Compose.tsx", "ShowExtras.tsx", "Studio.tsx", "Autopilot.tsx", "retry.ts"]) {
      expect(text(f), f).toMatch(/await ask\(/);
    }
    expect(text("Supervisor.tsx")).toMatch(/pricing/);   // its confirm sheet is opened by price()/priceBatch(), which look the price up first
  });

  it("the keyframe re-rolls in SelectReview ask first", () => {
    const t = text("SelectReview.tsx");
    expect(t).toMatch(/askOne\(shot\)\)\s*void queue\(\[shot\]/);
    expect(t).toMatch(/askOne\(id\) && queue\(\[id\]/);
  });

  it("the look check's \"make these stills again\" prices the batch and asks before it queues", () => {
    const t = text("SelectReview.tsx");
    expect(t).toMatch(/const rerollMany[\s\S]*?api\.renderEstimate[\s\S]*?await ask\([\s\S]*?\)\) void queue\(list, "image", 1, \[note\]\)/);
  });

  it("\"Test one shot first\" queues only from the confirmation that shows the price", () => {
    const t = text("OneShotTest.tsx");
    expect(t).toMatch(/<ConfirmRender[\s\S]*?onConfirm=\{go\}/);                    // the price sheet's Confirm is the only way in
    expect(t.match(/api\.queueRender\(/g)).toHaveLength(1);
    expect(t.slice(t.indexOf("const go = async"), t.indexOf("const go = async") + 120)).toMatch(/shot/);
    expect(t).not.toMatch(/onClick=\{go\}/);                                     // no button bypasses the sheet
  });
});

it("the lip-sync price window is given the project and shot it prices", async () => {
  const { readFileSync } = await import("node:fs");
  expect(readFileSync("src/Render.tsx", "utf8")).toMatch(/\{lipFor && <ConfirmRender[^>]*?[\s\S]*?dir=\{dir\} shots=\{\[shot\.id\]\}/);
});
