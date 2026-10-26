// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { CheaperRetry } from "../../CheaperRetry";
import type { Job } from "../../api";

const failed = { id: "j1", shot_id: "S01-01", state: "failed", kind: "video", provider: "kie", model: "kie/failed", plan: "production", created: 1, updated: 2 } as unknown as Job;
const options = { can: true, original_usd: 1, options: [{ provider: "fal", model: "fal/cheap", label: "Cheap", price_usd: 0.2, cheaper: true, saves_usd: 0.8, strength: "", warning: "" }] };

beforeEach(() => {
  fake.reset();
  fake.on("retry_cheaper", (a) => (a?.action === "options" ? options : { jobs: [{ id: "new1" }] }));
  fake.on("spend_plan", () => ({ provider: "fal", kind: "video", shots: ["S01-01"], free: false }));
  fake.on("confirm_spend", () => "retry-token");
});
afterEach(cleanup);

describe("trying a failed render again on a cheaper model", () => {
  it("shows the price, and only after the click confirms it binds a token to the batch the shell planned and retries with it", async () => {
    const user = userEvent.setup();
    const onJobs = vi.fn();
    render(<CheaperRetry dir="/p" job={failed} onJobs={onJobs} />);
    await user.click(screen.getByRole("button", { name: /Try a cheaper model/ }));
    await user.click(await screen.findByRole("button", { name: "Use this" }));
    expect(await screen.findByText(/About \$0\.20/)).toBeInTheDocument();
    expect(fake.called("spend_plan")).toHaveLength(0);          // looking at the price spends and plans nothing
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(onJobs).toHaveBeenCalled());
    expect(fake.called("spend_plan")[0].args).toMatchObject({ command: "retry_cheaper", action: "retry", dir: "/p", data: { job: "j1", provider: "fal", model: "fal/cheap" } });
    expect(fake.called("confirm_spend")[0].args).toEqual({ dir: "/p", shots: ["S01-01"], provider: "fal", kind: "video" });
    expect(fake.called("retry_cheaper").find((c) => c.args?.action === "retry")?.args).toMatchObject({ spendToken: "retry-token" });
  });

  it("says no to the price and nothing is planned, confirmed or queued", async () => {
    const user = userEvent.setup();
    render(<CheaperRetry dir="/p" job={failed} onJobs={() => {}} />);
    await user.click(screen.getByRole("button", { name: /Try a cheaper model/ }));
    await user.click(await screen.findByRole("button", { name: "Use this" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(fake.called("spend_plan")).toHaveLength(0);
    expect(fake.called("confirm_spend")).toHaveLength(0);
    expect(fake.called("retry_cheaper").some((c) => c.args?.action === "retry")).toBe(false);
  });

  it("shows the shell's refusal instead of hiding it", async () => {
    const user = userEvent.setup();
    fake.on("retry_cheaper", (a) => { if (a?.action === "retry") throw "This render was not confirmed."; return options; });
    render(<CheaperRetry dir="/p" job={failed} onJobs={() => {}} />);
    await user.click(screen.getByRole("button", { name: /Try a cheaper model/ }));
    await user.click(await screen.findByRole("button", { name: "Use this" }));
    await user.click(await screen.findByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/not confirmed/);
  });
});
