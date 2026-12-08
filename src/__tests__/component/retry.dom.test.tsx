// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

let answer = true;
const ask = vi.fn(async (_message: string, _opts?: unknown) => answer);
const retry = vi.fn(async () => ({ id: "j1" }));
const estimate = vi.fn(async () => ({ usd: 0.42, basis: "list price" }));
vi.mock("../../ask", () => ({ ask }));
vi.mock("../../api", () => ({ api: { retryRender: retry, renderEstimate: estimate } }));
const { retryRender } = await import("../../retry");
const job = { id: "j1", provider: "fal", model: "m/x", shot_id: "S01-01", kind: "video" };

beforeEach(() => { answer = true; ask.mockClear(); retry.mockClear(); });

describe("sending a render again", () => {
  it("shows the price and sends only after yes", async () => {
    await retryRender("d", job);
    expect(ask).toHaveBeenCalledWith(expect.stringContaining("charged again. About $0.42."), { ok: "Send and pay" });
    expect(retry).toHaveBeenCalledWith("d", "j1", "S01-01", "fal", "video");
  });
  it("sends nothing after no", async () => {
    answer = false;
    expect(await retryRender("d", job)).toBeNull();
    expect(retry).not.toHaveBeenCalled();
  });
  it("points at the free check when the service already has the render", async () => {
    await retryRender("d", { ...job, provider_job_id: "r9" });
    expect(ask).toHaveBeenCalledWith(expect.stringContaining("Check again (no charge)"), expect.anything());
  });
  it("does not ask for local ComfyUI work, which is free", async () => {
    await retryRender("d", { ...job, provider: "comfyui" });
    expect(ask).not.toHaveBeenCalled();
    expect(retry).toHaveBeenCalled();
  });
});
