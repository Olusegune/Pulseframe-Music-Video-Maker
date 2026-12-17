// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { LookCheck } from "../../LookCheck";
import { SelectReview } from "../../SelectReview";
import { ConfirmRender } from "../../Render";
import type { BoardShot, KeyframeCheck, LookFinding } from "../../api";

const cast: LookFinding = { id: "cast", level: "fix", title: "The whole film leans yellow", shots: ["S01-01", "S01-02", "S01-03"], fix: "neutralise", applied: false,
  reroll: ["S01-01", "S01-02", "S01-03"], reroll_note: "neutral white balance", advice: "Nearly every picture has the same yellow tint, so the video will too." };
const report = (over: Partial<KeyframeCheck> = {}): KeyframeCheck => ({ checked: 3, total: 3, ok: false, faces_compared: false, cast: { name: "yellow", amount: 0.09 }, findings: [{ ...cast }], ...over });
const sig = "S01-01=a.png|S01-02=b.png|S01-03=c.png";

beforeEach(() => {
  fake.reset();
  fake.on("keyframe_check", (a) => (a?.action === "fix" ? report({ ok: true, findings: [{ ...cast, applied: true }] }) : report()));
});
afterEach(cleanup);

describe("the look check", () => {
  it("names the problem in plain words and fixes it for free at export, without queueing or confirming anything", async () => {
    render(<LookCheck dir="/p" shots={["S01-01"]} signature={sig} onReroll={() => {}} />);
    expect(await screen.findByText("The whole film leans yellow")).toBeInTheDocument();
    expect(screen.getByText(/so the video will too/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Neutralise when exporting" }));
    expect(await screen.findByText(/will be fixed when you export/)).toBeInTheDocument();
    expect(fake.called("keyframe_check").find((c) => c.args?.action === "fix")?.args).toMatchObject({ dir: "/p", data: { fix: "neutralise" } });
    expect(screen.queryByRole("button", { name: "Neutralise when exporting" })).toBeNull();
    for (const c of ["confirm_spend", "queue_render"]) expect(fake.called(c)).toHaveLength(0);
  });

  it("hands 'make these stills again' to the parent (which shows the price) and does nothing itself", async () => {
    const onReroll = vi.fn();
    render(<LookCheck dir="/p" shots={[]} signature={sig} onReroll={onReroll} />);
    await userEvent.click(await screen.findByRole("button", { name: /Make these 3 stills again/ }));
    expect(onReroll).toHaveBeenCalledWith(["S01-01", "S01-02", "S01-03"], "neutral white balance");
    expect(fake.called("confirm_spend")).toHaveLength(0);
  });

  it("says plainly when there is nothing wrong, and that faces are not compared", async () => {
    fake.on("keyframe_check", () => report({ ok: true, findings: [] }));
    render(<LookCheck dir="/p" shots={[]} signature={sig} onReroll={() => {}} />);
    expect(await screen.findByText(/No problems found in 3 keyframes/)).toBeInTheDocument();
    expect(screen.getByText(/Faces are not compared/)).toBeInTheDocument();
  });

  it("shows nothing and runs nothing until there are keyframes", () => {
    const { container } = render(<LookCheck dir="/p" shots={[]} signature="" onReroll={() => {}} />);
    expect(container).toBeEmptyDOMElement();
    expect(fake.called("keyframe_check")).toHaveLength(0);
  });

  it("shows a failed check instead of hiding it", async () => {
    fake.on("keyframe_check", () => { throw "Make at least two keyframes first."; });
    render(<LookCheck dir="/p" shots={[]} signature={sig} onReroll={() => {}} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/at least two keyframes/);
  });
});

describe("the look check inside the keyframe review", () => {
  const shot = (id: string) => ({ id, scene: 1, start: 0, end: 2, beat: "x", performers: [], status: "planned", locked: false, approved: null, thumb_src: null, thumb_source: "placeholder", preview: null, keyframe: null, versions: [], references: [] }) as unknown as BoardShot;
  const opt = (n: string) => ({ chosen: `kf/${n}.png`, options: [{ job: `j${n}`, image: `kf/${n}.png`, model: "m", provider: "fal", created: 1, rejected: false, check: null }], active: 0, failed: 0 });

  beforeEach(() => {
    fake.on("routing", (a) => (a?.data && (a.data as { kind?: string }).kind === "video" ? { provider: "fal", model: "v", label: "Video" } : { provider: "fal", model: "flux", label: "Flux" }));
    fake.on("direction", () => ({ scenes: [] }));
    fake.on("library", (a) => (a?.action === "keyframe_options" ? { "S01-01": opt("a"), "S01-02": opt("b"), "S01-03": opt("c") } : {}));
    fake.on("render_estimate", () => ({ provider: "fal", model: "flux", shots: 3, usd: 0.3, usd_known: 0.3, unknown: 0, basis: "x" }));
    fake.on("confirm_spend", () => "tok");
    fake.on("queue_render", () => []);
  });
  const open = () => render(<SelectReview dir="/p" shots={["S01-01", "S01-02", "S01-03"].map(shot)} sections={[]} initial={["S01-01", "S01-02", "S01-03"]} start="review" onClose={() => {}} onQueued={() => {}} />);

  it("makes the flagged stills again only after the price is shown and accepted, with the advice as the note", async () => {
    open();
    await userEvent.click(await screen.findByRole("button", { name: /Make these 3 stills again/ }));
    expect(await screen.findByText(/≈ \$0\.30/)).toBeInTheDocument();
    expect(fake.called("confirm_spend")).toHaveLength(0);                        // looking at the price spends and confirms nothing
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(fake.called("queue_render")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: /Make these 3 stills again/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));
    await waitFor(() => expect(fake.called("queue_render")).toHaveLength(1));
    expect(fake.called("confirm_spend")[0].args).toEqual({ dir: "/p", shots: ["S01-01", "S01-02", "S01-03"], provider: "fal", kind: "image" });
    expect(fake.called("queue_render")[0].args).toMatchObject({ kind: "image", fixNotes: ["neutral white balance"], spendToken: "tok" });
  });
});

describe("the look check beside a video price", () => {
  beforeEach(() => {
    fake.on("render_estimate", () => ({ provider: "fal", model: "m", shots: 3, usd: 1.5, usd_known: 1.5, unknown: 0, basis: "x" }));
    fake.on("checkup", () => ({ items: [] }));
  });
  const sheet = () => render(<ConfirmRender count={3} seconds={0} provider="fal" model="Kling" onCancel={() => {}} onConfirm={() => {}} dir="/p" shots={["S01-01", "S01-02", "S01-03"]} modelId="m" />);

  it("warns before the money is spent, offers the free fix, and leaves making stills again to the keyframe review", async () => {
    sheet();
    expect(await screen.findByText("The whole film leans yellow")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Neutralise when exporting" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /stills again/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Render · ≈ \$1\.50/ })).toBeEnabled();      // a warning, not a block
  });

  it("says nothing at all when the keyframes look fine", async () => {
    fake.on("keyframe_check", () => report({ ok: true, findings: [] }));
    sheet();
    await screen.findByRole("button", { name: /Render · ≈ \$1\.50/ });
    await waitFor(() => expect(fake.called("keyframe_check")).toHaveLength(1));
    expect(screen.queryByRole("region", { name: "Look check" })).toBeNull();
  });
});

describe("Test one shot first from the video step of the keyframe review", () => {
  const shot = (id: string, s: number) => ({ id, scene: 1, start: s, end: s + 3, beat: "x", performers: ["Sege"], status: "planned", locked: false, approved: null, thumb_src: null, thumb_source: "placeholder", preview: null, keyframe: null, versions: [], references: [] }) as unknown as BoardShot;
  it("opens the one-shot sheet with a price to come, and queues nothing", async () => {
    const opt = (n: string) => ({ chosen: `kf/${n}.png`, options: [{ job: `j${n}`, image: `kf/${n}.png`, model: "m", provider: "fal", created: 1, rejected: false, check: null }], active: 0, failed: 0 });
    fake.on("routing", () => ({ provider: "fal", model: "kling", label: "Kling" }));
    fake.on("direction", () => ({ scenes: [] }));
    fake.on("library", (a) => (a?.action === "keyframe_options" ? { A: opt("a"), B: opt("b") } : {}));
    render(<SelectReview dir="/p" shots={[shot("A", 0), shot("B", 10)]} sections={[]} initial={["A", "B"]} start="review" onClose={() => {}} onQueued={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: /Next: video \(2\)/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Test one shot first" }));
    expect(await screen.findByRole("combobox", { name: "Test shot" })).toBeInTheDocument();
    expect(fake.called("queue_render")).toHaveLength(0);
    expect(fake.called("confirm_spend")).toHaveLength(0);
  });
});

describe("comparing faces (opt-in, not free)", () => {
  const plan = { people: { Sege: 3, Amara: 2 }, pictures: 5, can: true, reason: "", empty: "" };
  const odd = { id: "faces:Sege", level: "warn", title: "Sege may look different in 1 shot", shots: ["S01-03"], fix: null, applied: false, reroll: ["S01-03"], reroll_note: "keep Sege's face", advice: "S01-03: much older." };
  const answer = (faces: unknown, p: unknown = plan) => (a: Record<string, unknown> | undefined) => (a?.action === "faces_plan" ? p : a?.action === "faces" ? faces : report({ ok: true, findings: [] }));
  const open = (props = {}) => render(<LookCheck dir="/p" shots={["S01-01", "S01-02", "S01-03"]} signature={sig} onReroll={() => {}} {...props} />);
  beforeEach(() => { fake.on("keyframe_check", answer({ people: plan.people, pictures: 5, findings: [odd], model: "m" })); });

  it("says what is sent and what it costs, and sends nothing when you say no", async () => {
    open();
    await userEvent.click(await screen.findByRole("button", { name: /Compare faces/ }));
    expect(await screen.findByText(/sends 5 small pictures of Sege \(3\), Amara \(2\)/)).toBeInTheDocument();
    expect(screen.getByText(/Cost: a few cents/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(fake.called("keyframe_check").some((c) => c.args?.action === "faces")).toBe(false);
    for (const c of ["confirm_spend", "queue_render"]) expect(fake.called(c)).toHaveLength(0);
  });

  it("after you agree, shows who looks different and hands making them again to the parent", async () => {
    const onReroll = vi.fn();
    open({ onReroll });
    await userEvent.click(await screen.findByRole("button", { name: /Compare faces/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Sege may look different in 1 shot")).toBeInTheDocument();
    expect(fake.called("keyframe_check").find((c) => c.args?.action === "faces")?.args).toMatchObject({ dir: "/p", data: { shots: ["S01-01", "S01-02", "S01-03"] } });
    await userEvent.click(screen.getByRole("button", { name: /Make this still again/ }));
    expect(onReroll).toHaveBeenCalledWith(["S01-03"], "keep Sege's face");
    expect(fake.called("confirm_spend")).toHaveLength(0);
  });

  it("when nothing is off, says the faces look consistent", async () => {
    fake.on("keyframe_check", answer({ people: plan.people, pictures: 5, findings: [], model: "m" }));
    open();
    await userEvent.click(await screen.findByRole("button", { name: /Compare faces/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/faces of 2 people look consistent/)).toBeInTheDocument();
  });

  it("explains what to set up when no model can see, and asks nothing", async () => {
    fake.on("keyframe_check", answer(null, { ...plan, can: false, reason: "Comparing faces needs an AI brain that can look at pictures." }));
    open();
    await userEvent.click(await screen.findByRole("button", { name: /Compare faces/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/AI brain that can look at pictures/);
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
  });

  it("is not offered beside a price, where only problems are shown", async () => {
    open({ quiet: true });
    await waitFor(() => expect(fake.called("keyframe_check")).toHaveLength(1));
    expect(screen.queryByRole("button", { name: /Compare faces/ })).toBeNull();
  });
});

describe("the price of keyframes", () => {
  beforeEach(() => { fake.on("render_estimate", () => ({ provider: "kie", model: "m", shots: 1, usd: 0.02, usd_known: 0.02, unknown: 0, basis: "x" })); fake.on("checkup", () => ({ items: [] })); });

  it("says that a still failing the check is made again and billed again", () => {
    render(<ConfirmRender count={1} seconds={0} provider="kie" model="Nano Banana" kind="image" onCancel={() => {}} onConfirm={() => {}} />);
    expect(screen.getByText(/made again once and billed again/)).toBeInTheDocument();
    expect(screen.queryByText(/never re-sends a render automatically/)).toBeNull();
  });
});

describe("the price of a lip-sync pass", () => {
  it("is asked for and shown, even when the provider publishes none", async () => {
    fake.on("render_estimate", () => ({ provider: "kie", model: "m", shots: 1, usd: null, usd_known: 0, unknown: 1, basis: "has not been used on this computer yet" }));
    render(<ConfirmRender count={1} seconds={0} provider="kie" model="Lip sync" kind="lipsync" dir="/p" shots={["S04-04"]} modelId="m" onCancel={() => {}} onConfirm={() => {}} />);
    expect(await screen.findByText(/has not been used on this computer yet/)).toBeInTheDocument();
    expect(fake.called("render_estimate")[0].args).toMatchObject({ kind: "lipsync", shots: ["S04-04"] });
  });

  it("never leaves the price box blank", () => {
    render(<ConfirmRender count={1} seconds={0} provider="kie" model="Lip sync" kind="lipsync" onCancel={() => {}} onConfirm={() => {}} />);
    expect(screen.getByText(/could not be worked out here/)).toBeInTheDocument();
  });
});

describe("singing shots on a model that cannot hear", () => {
  it("are named beside the price", async () => {
    fake.on("checkup", () => ({ items: [] }));
    fake.on("render_estimate", () => ({ provider: "kie", model: "m", shots: 1, usd: 0.15, usd_known: 0.15, unknown: 0, basis: "x", unheard_shots: ["S03-02"] }));
    render(<ConfirmRender count={1} seconds={0} provider="kie" model="Hailuo" dir="/p" shots={["S03-02"]} modelId="m" onCancel={() => {}} onConfirm={() => {}} />);
    expect(await screen.findByText(/S03-02 has someone singing/)).toBeInTheDocument();
  });
});

describe("what the lip-sync price sheet warns about", () => {
  it("shows each note the engine sends", async () => {
    fake.on("render_estimate", () => ({ provider: "fal", model: "m", shots: 1, usd: 1, usd_known: 1, unknown: 0, basis: "per minute", lip_notes: ["This song has no separate voice track."] }));
    render(<ConfirmRender count={1} seconds={0} provider="fal" model="Lip sync" kind="lipsync" dir="/p" shots={["S04-04"]} modelId="m" onCancel={() => {}} onConfirm={() => {}} />);
    expect(await screen.findByText("This song has no separate voice track.")).toBeInTheDocument();
  });
});
