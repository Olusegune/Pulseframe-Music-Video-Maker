// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { AgentSheet } from "../../AgentSheet";

const render1 = { id: "abc123", tool: "render_shots", args: { shots: ["S01-02", "S01-01"], provider: "fal", model: "m", kind: "image" }, reason: "r", status: "pending", actor: "agent:x", created: 1, cost: { usd: 0.8, shots: 2, provider: "fal" } };
const other = { id: "def456", tool: "lock_shots", args: { shots: ["S01-01"] }, reason: "", status: "pending", actor: "agent:x", created: 2 };

beforeEach(() => {
  fake.reset();
  fake.on("agent", (a) => (a?.action === "proposals" ? { proposals: [render1, other] } : { queued: 2 }));
  fake.on("confirm_spend", () => "the-token");
});
afterEach(cleanup);

describe("applying an agent's request to render", () => {
  it("asks the shell for a token bound to the request's own shots, provider and kind, and applies with it", async () => {
    const user = userEvent.setup();
    render(<AgentSheet dir="/p" onClose={() => {}} />);
    await user.click(await screen.findByRole("button", { name: /Render \(about \$0\.80\)/ }));
    await waitFor(() => expect(fake.called("agent").some((c) => c.args?.action === "apply")).toBe(true));
    expect(fake.called("confirm_spend")[0].args).toEqual({ dir: "/p", shots: ["S01-02", "S01-01"], provider: "fal", kind: "image" });
    expect(fake.called("agent").find((c) => c.args?.action === "apply")?.args).toMatchObject({ id: "abc123", spendToken: "the-token" });
  });

  it("applying something that costs nothing asks for no token", async () => {
    const user = userEvent.setup();
    render(<AgentSheet dir="/p" onClose={() => {}} />);
    const apply = (await screen.findAllByRole("button", { name: "Apply" }))[0];
    await user.click(apply);
    await waitFor(() => expect(fake.called("agent").some((c) => c.args?.action === "apply")).toBe(true));
    expect(fake.called("confirm_spend")).toHaveLength(0);
    expect(fake.called("agent").find((c) => c.args?.action === "apply")?.args).toMatchObject({ id: "def456", spendToken: null });
  });
});
