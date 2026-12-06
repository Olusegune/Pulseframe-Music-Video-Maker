// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { AssistantPanel, recipientLine } from "../../AssistantPanel";

const renderAsk = { id: "abc123", tool: "render_shots", args: { shots: ["S01-02"], provider: "fal", model: "m", kind: "image" }, reason: "r", status: "pending", actor: "chat", created: 1, cost: { usd: 0.4, shots: 1, provider: "fal" } };
const outside = { id: "def456", tool: "lock_shots", args: { shots: ["S01-01"] }, reason: "", status: "pending", actor: "agent:claude", created: 2 };
const saved = [{ role: "user", content: "render it" }, { role: "assistant", content: "I've asked.", steps: [{ tool: "render_shots", status: "proposed", proposal: "abc123", cost: { usd: 0.4 } }] }];

const panel = (open = true) => <AssistantPanel dir="/p" open={open} onOpen={() => {}} onFold={() => {}} />;
const sent = (action: string) => fake.called("director_chat").filter((c) => c.args?.action === action);

beforeEach(() => {
  fake.reset();
  fake.on("director_chat", (a) => (a?.action === "history" ? { messages: saved } : a?.action === "who" ? { provider: "ollama", name: "Ollama", local: true, model: "q" }
    : a?.action === "clear" ? { messages: [] } : { reply: "Answered.", steps: [], proposals: [], mode: "propose" }));
  fake.on("agent", (a) => (a?.action === "proposals" ? { proposals: [renderAsk, outside] } : {}));
  fake.on("confirm_spend", () => "the-token");
});
afterEach(cleanup);

describe("the docked assistant", () => {
  it("shows the saved conversation, where messages go, and what an outside program suggested", async () => {
    render(panel());
    expect(await screen.findByText("I've asked.")).toBeInTheDocument();
    expect(await screen.findByText(/Stays on this computer \(Ollama\)/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Also waiting for you" })).toHaveTextContent("from agent:claude");
    expect(sent("send")).toHaveLength(0);                                              // opening it sends nothing
  });

  it("a render is only started by the button showing its price, with a token bound to that request", async () => {
    const user = userEvent.setup();
    render(panel());
    const go = await screen.findByRole("button", { name: /Render \(about \$0\.40\)/ });
    expect(fake.called("confirm_spend")).toHaveLength(0);
    await user.click(go);
    await waitFor(() => expect(fake.called("agent").some((c) => c.args?.action === "apply")).toBe(true));
    expect(fake.called("confirm_spend")[0].args).toEqual({ dir: "/p", shots: ["S01-02"], provider: "fal", kind: "image" });
  });

  it("sends with Enter, asks first by default, and clears only after a second click", async () => {
    const user = userEvent.setup();
    render(panel());
    await screen.findByText("I've asked.");
    await user.type(screen.getByRole("textbox", { name: "Your message" }), "hello{Enter}");
    expect(await screen.findByText("Answered.")).toBeInTheDocument();
    expect(sent("send")[0].args).toMatchObject({ data: { message: "hello", mode: "propose" } });
    await user.click(screen.getByRole("button", { name: "Clear conversation" }));
    expect(sent("clear")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(screen.queryByText("Answered.")).not.toBeInTheDocument());
  });

  it("folded, it does not read the conversation and shows how many suggestions wait", async () => {
    render(panel(false));
    expect(await screen.findByLabelText("2 suggestions waiting")).toBeInTheDocument();
    expect(fake.called("director_chat")).toHaveLength(0);
  });

  it("once answered, the line no longer says it is waiting", async () => {
    fake.on("agent", () => ({ proposals: [{ ...renderAsk, status: "applied" }] }));
    render(panel());
    expect(await screen.findByText(/You applied it/)).toBeInTheDocument();
    expect(screen.queryByText(/until you say so/)).not.toBeInTheDocument();
  });

  it("says plainly where a message goes", () => {
    expect(recipientLine({ provider: "openrouter", name: "OpenRouter", local: false, model: "m" })).toContain("Goes to OpenRouter");
    expect(recipientLine(null)).toContain("AI brain chosen in Settings");
  });
});
