// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { TestShotSheet, TestShotWatch } from "../../OneShotTest";
import { ConfirmRender } from "../../Render";
import type { BoardShot, Job } from "../../api";

const shot = (id: string, start: number, over = {}) => ({ id, scene: 1, start, end: start + 3, beat: `beat ${id}`, performers: ["Sege"], status: "planned", locked: false, approved: null, thumb_src: null, thumb_source: "keyframe", preview: null, keyframe: "kf.png", versions: [], references: [], ...over }) as unknown as BoardShot;
const shots = [shot("S01-01", 0), shot("S01-02", 10), shot("S01-03", 20), shot("S01-04", 30, { locked: true })];
const ids = shots.map((s) => s.id);
const props = { dir: "/p", shots, candidates: ids, suggested: { id: "S01-02", why: ["a face close enough to judge"] }, provider: "fal", label: "Kling", modelId: "kling", onQueued: vi.fn(), onCancel: vi.fn() };

beforeEach(() => {
  fake.reset(); props.onQueued.mockClear(); props.onCancel.mockClear();
  fake.on("render_estimate", (a) => ({ provider: "fal", model: "kling", shots: (a?.shots as string[]).length, usd: 0.5 * (a?.shots as string[]).length, usd_known: 1, unknown: 0, basis: "per second" }));
  fake.on("checkup", () => ({ items: [] }));
  fake.on("confirm_spend", () => "tok");
  fake.on("queue_render", (a) => [{ id: "j1", shot_id: (a?.shots as string[])[0], state: "queued" }]);
});
afterEach(cleanup);

describe("Test one shot first", () => {
  it("proposes the shot the picker chose, never a locked one, and says why", () => {
    render(<TestShotSheet {...props} />);
    expect(screen.getByRole("combobox", { name: "Test shot" })).toHaveValue("S01-02");
    expect(screen.queryByRole("option", { name: /S01-04/ })).toBeNull();
    expect(screen.getByText(/Chosen for you: it has a face close enough to judge/)).toBeInTheDocument();
  });

  it("shows the one-shot price and queues nothing until that price is confirmed, then queues exactly that shot with its own token", async () => {
    const user = userEvent.setup();
    render(<TestShotSheet {...props} />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Test shot" }), "S01-03");        // the user may choose another
    await user.click(screen.getByRole("button", { name: "Next: see the price" }));
    expect(await screen.findByText("≈ $0.50")).toBeInTheDocument();
    expect(fake.called("render_estimate")[0].args).toMatchObject({ shots: ["S01-03"] });
    expect(fake.called("confirm_spend")).toHaveLength(0);
    expect(fake.called("queue_render")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: /Render · ≈ \$0\.50/ }));
    await waitFor(() => expect(props.onQueued).toHaveBeenCalled());
    expect(fake.called("confirm_spend")[0].args).toEqual({ dir: "/p", shots: ["S01-03"], provider: "fal", kind: "video" });
    expect(fake.called("queue_render")[0].args).toMatchObject({ shots: ["S01-03"], spendToken: "tok" });
    expect(props.onQueued.mock.calls[0][1]).toBe("S01-03");
  });

  it("cancelling at the price spends nothing", async () => {
    const user = userEvent.setup();
    render(<TestShotSheet {...props} />);
    await user.click(screen.getByRole("button", { name: "Next: see the price" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(fake.called("confirm_spend")).toHaveLength(0);
    expect(fake.called("queue_render")).toHaveLength(0);
    expect(props.onQueued).not.toHaveBeenCalled();
  });

  it("shows the shell's refusal instead of pretending it started", async () => {
    const user = userEvent.setup();
    fake.on("confirm_spend", () => { throw "That isn't a PULSEFRAME project."; });
    render(<TestShotSheet {...props} />);
    await user.click(screen.getByRole("button", { name: "Next: see the price" }));
    await user.click(await screen.findByRole("button", { name: /Render · / }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/isn't a PULSEFRAME project/);
    expect(props.onQueued).not.toHaveBeenCalled();
  });
});

describe("the test shot's result", () => {
  const job = (state: string, over = {}) => ({ id: "j1", shot_id: "S01-02", state, output: "takes/a.mp4", ...over }) as unknown as Job;
  const watch = (j: Job | undefined, extra = {}) => { const f = { onApplyAll: vi.fn(), onChangeLook: vi.fn(), onDismiss: vi.fn() }; render(<TestShotWatch dir="/p" shot="S01-02" job={j} remaining={7} {...f} {...extra} />); return f; };

  it("while it renders, says the other shots are untouched and offers no choice yet", () => {
    watch(job("submitted"));
    expect(screen.getByRole("status")).toHaveTextContent(/other shots are untouched/);
    expect(screen.queryByRole("button", { name: /Apply to all/ })).toBeNull();
  });

  it("when it is ready, shows the video and the two choices: apply to all (which opens the price) or change the look", async () => {
    const f = watch(job("ready"));
    expect(screen.getByLabelText("Test render of S01-02")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Apply to all: render the other 7 shots/ }));
    await userEvent.click(screen.getByRole("button", { name: /Change the look/ }));
    expect(f.onApplyAll).toHaveBeenCalledOnce();
    expect(f.onChangeLook).toHaveBeenCalledOnce();
    expect(fake.called("queue_render")).toHaveLength(0);                         // applying is only a request for the price sheet
  });

  it("when it fails, says so and still lets the look be changed", () => {
    watch(job("failed", { output: null, error: "Provider refused" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/did not finish: Provider refused/);
    expect(screen.queryByRole("button", { name: /Apply to all/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Change the look/ })).toBeInTheDocument();
  });
});

describe("the render confirmation", () => {
  it("offers 'Test one shot first' only when given a way to, and only for more than one shot", async () => {
    const onTest = vi.fn();
    const { rerender } = render(<ConfirmRender count={8} seconds={0} provider="fal" model="Kling" onCancel={() => {}} onConfirm={() => {}} onTestFirst={onTest} />);
    await userEvent.click(screen.getByRole("button", { name: "Test one shot first" }));
    expect(onTest).toHaveBeenCalledOnce();
    rerender(<ConfirmRender count={8} seconds={0} provider="fal" model="Kling" onCancel={() => {}} onConfirm={() => {}} />);
    expect(screen.queryByRole("button", { name: "Test one shot first" })).toBeNull();
    rerender(<ConfirmRender count={1} seconds={0} provider="fal" model="Kling" onCancel={() => {}} onConfirm={() => {}} onTestFirst={onTest} />);
    expect(screen.queryByRole("button", { name: "Test one shot first" })).toBeNull();
  });
});
