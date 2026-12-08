// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, type Job } from "../../api";
import { ModelCompare, perModel, total } from "../../ModelCompare";

const job = (id: string, model: string, created: number, more: Partial<Job> = {}) =>
  ({ id, model, created, provider: "kie", shot_id: "S1", state: "ready", kind: "video", output: `renders/${id}.mp4`, ...more }) as Job;
const catalog = [{ provider: "kie", model: "b/two", title: "Two", category: "", rec: 1 }];
const mount = (jobs: Job[] = []) => render(<ModelCompare dir="d" shot="S1" jobs={jobs} keys={{ kie: true, fal: false, google: false } as never} start={{ provider: "kie", model: "a/one" }}
  approved={null} onQueued={() => {}} onUse={() => {}} onClose={() => {}} />);

beforeEach(() => {
  vi.spyOn(api, "renderCatalog").mockResolvedValue(catalog);
  vi.spyOn(api, "renderPreview").mockImplementation((async (_d: string, _s: string, _p: string, model: string) => ({ manifest: { title: model }, payload: {} })) as never);
  vi.spyOn(api, "renderEstimate").mockImplementation((async (_d: string, _s: string[], _p: string, model: string) => ({ usd: model === "a/one" ? 0.4 : 0.25 })) as never);
  vi.spyOn(api, "ensureRenderer").mockResolvedValue(undefined);
  vi.spyOn(api, "mediaUrl").mockImplementation((p: string) => p);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("comparing models", () => {
  it("quotes each model and the total, and sends nothing until the button", async () => {
    const queue = vi.spyOn(api, "queueRender").mockResolvedValue([job("n", "a/one", 1)]);
    mount();
    expect(screen.getByRole("button", { name: "Choose at least two models" })).toHaveProperty("disabled", true);
    await userEvent.click(screen.getByRole("button", { name: "Add a model: none chosen" }));
    await userEvent.click(screen.getByRole("button", { name: /Two/ }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("≈ $0.65"));
    expect(queue).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Render 2 takes" }));
    await waitFor(() => expect(queue.mock.calls.map((c) => c[3])).toEqual(["a/one", "b/two"]));
  });

  it("says which model was refused and still sends the others", async () => {
    vi.spyOn(api, "queueRender").mockImplementation((async (_d: string, _s: string[], _p: string, model: string) => {
      if (model === "b/two") throw new Error("Over budget");
      return [job("n", model, 1)];
    }) as never);
    mount();
    await userEvent.click(screen.getByRole("button", { name: "Add a model: none chosen" }));
    await userEvent.click(screen.getByRole("button", { name: /Two/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Render 2 takes" }));
    expect((await screen.findByRole("alert")).textContent).toContain("b/two: Over budget");
  });

  it("shows the newest take of each model side by side", async () => {
    mount([job("old", "a/one", 1), job("new", "a/one", 3), job("other", "b/two", 2, { state: "submitted", output: null })]);
    expect(screen.getAllByRole("figure")).toHaveLength(2);
    expect(screen.getByText("Rendering…")).toBeTruthy();
  });

  it("starts the clips again when each has ended or cannot be read", async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    mount([job("good", "a/one", 2), job("broken", "b/two", 1)]);
    await userEvent.click(screen.getByRole("button", { name: "Side by side" }));
    const [a, b] = Array.from(document.querySelectorAll("video"));
    Object.defineProperty(a, "ended", { value: true });
    fireEvent.ended(a);
    expect(play).not.toHaveBeenCalled();            // the other is still playing
    Object.defineProperty(b, "error", { value: { code: 4 } });
    fireEvent.ended(a);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it("keeps one take per model and never counts an unpublished price as free", () => {
    expect(perModel([job("old", "m", 1), job("new", "m", 2), job("x", "m2", 0, { state: "dismissed" })]).map((j) => j.id)).toEqual(["new"]);
    expect(total([{ usd: 1 } as never, { usd: null, kie_usd_est: 0.5 } as never, { usd: null } as never])).toEqual({ usd: 1.5, rough: true, unpriced: 1 });
  });
});

it("requires fresh confirmation when a comparison price changes", async () => {
  const queue = vi.spyOn(api, "queueRender").mockResolvedValue([job("n", "a/one", 1)]);
  mount();
  await userEvent.click(screen.getByRole("button", { name: "Add a model: none chosen" }));
  await userEvent.click(screen.getByRole("button", { name: /Two/ }));
  const button = await screen.findByRole("button", { name: "Render 2 takes" });
  await waitFor(() => expect(button).toHaveProperty("disabled", false));
  vi.mocked(api.renderEstimate).mockResolvedValue({ usd: 10 } as never);
  await userEvent.click(button);
  expect((await screen.findByRole("alert")).textContent).toMatch(/inputs or prices changed/);
  expect(queue).not.toHaveBeenCalled();
});

it("discloses supported and omitted references for each model", async () => {
  vi.mocked(api.renderPreview).mockResolvedValue({ manifest: { title: "A" }, payload: {}, references: [{ label: "Ada identity", media: "image", path: "ada.png" }], dropped_references: ["Walk pose"] } as never);
  mount();
  await userEvent.click(await screen.findByText("Inputs for this model"));
  expect(screen.getByText(/Ada identity · image · ada.png/)).toBeTruthy();
  expect(screen.getByText(/Not sent: Walk pose/)).toBeTruthy();
});
