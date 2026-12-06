// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));
const chosen = vi.hoisted(() => ({ paths: [] as string[], drop: null as null | ((e: unknown) => void) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(async () => chosen.paths) }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: vi.fn(async (f: (e: unknown) => void) => { chosen.drop = f; return () => {}; }) }) }));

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

  it("an added file is only checked until Send, then goes by path, can only suggest, and is cleared", async () => {
    const user = userEvent.setup();
    fake.on("director_chat", (a) => (a?.action === "history" ? { messages: [] } : a?.action === "who" ? { provider: "openai", name: "OpenAI", local: false, model: "" }
      : a?.action === "attach" ? { name: "notes.txt", cut: false, chars: 5 } : { reply: "Read it.", steps: [], proposals: [], mode: "propose" }));
    render(panel());
    await screen.findByText(/Goes to OpenAI/);
    await user.click(screen.getByRole("checkbox"));                                     // make changes straight away: on
    chosen.paths = ["C:/x/notes.txt"];
    await user.click(screen.getByRole("button", { name: "Add file" }));
    expect(await screen.findByRole("button", { name: "Remove notes.txt" })).toBeInTheDocument();
    expect(sent("send")).toHaveLength(0);
    expect(screen.getByRole("checkbox")).toBeDisabled();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByText(/The file \(text, or a small copy of a picture\) goes with it/)).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Your message" }), "use this{Enter}");
    expect(await screen.findByText("Read it.")).toBeInTheDocument();
    expect(sent("send")[0].args).toMatchObject({ data: { message: "use this", mode: "propose", files: ["C:/x/notes.txt"] } });
    expect(screen.getByText("Attached: notes.txt")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove notes.txt" })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox")).toBeDisabled();                                 // still: the file's words may be in the reply
  });

  it("takes a file dropped on the panel, not one dropped elsewhere, and says why one is refused", async () => {
    fake.on("director_chat", (a) => { if (a?.action === "attach") throw "x.pdf: only text files can be added (TXT, MD or LRC)."; return a?.action === "history" ? { messages: [] } : {}; });
    render(panel());
    await waitFor(() => expect(chosen.drop).not.toBeNull());
    const el = screen.getByRole("complementary", { name: "Assistant" });
    el.getBoundingClientRect = () => ({ left: 100, right: 400, top: 0, bottom: 600 }) as DOMRect;
    chosen.drop!({ payload: { type: "drop", paths: ["C:/x.pdf"], position: { x: 10, y: 10 } } });
    expect(sent("attach")).toHaveLength(0);
    chosen.drop!({ payload: { type: "drop", paths: ["C:/x.pdf"], position: { x: 200, y: 100 } } });
    expect(await screen.findByRole("alert")).toHaveTextContent("only text files");
    expect(screen.queryByRole("list", { name: "Files to send" })).not.toBeInTheDocument();
  });

  it("shows a little copy of an added picture, and the picture a suggestion uses", async () => {
    const thumb = "data:image/jpeg;base64,AAAA", file = `agent/pictures/${"a".repeat(32)}.jpg`;
    (window as unknown as { __PF_MOCK__?: boolean }).__PF_MOCK__ = true;
    fake.on("director_chat", (a) => (a?.action === "attach" ? { name: "face.jpg", cut: false, chars: 0, thumb } : a?.action === "history" ? { messages: [] } : {}));
    fake.on("agent", () => ({ proposals: [{ id: "p1", tool: "picture_for_asset", args: { asset: "ada", file }, says: "Use this picture as Ada's picture", reason: "", status: "pending", actor: "chat", created: 1 },
      { id: "p2", tool: "picture_for_shot", args: { shot: "S01-01", file: "../../secret.png" }, says: "Use this picture as the start picture of S01-01", reason: "", status: "pending", actor: "chat", created: 2 }] }));
    render(panel());
    expect(await screen.findByText("Use this picture as Ada's picture")).toBeInTheDocument();
    const shown = screen.getAllByRole("img", { name: "The picture this suggestion uses" });
    expect(shown).toHaveLength(1);                                                        // a name the engine would not make is never loaded
    expect(shown[0]).toHaveAttribute("src", `/p/${file}`);
    chosen.paths = ["C:/x/face.jpg"];
    await userEvent.setup().click(screen.getByRole("button", { name: "Add file" }));
    const chips = await screen.findByRole("list", { name: "Files to send" });
    expect(chips.querySelector("img")).toHaveAttribute("src", thumb);
    delete (window as unknown as { __PF_MOCK__?: boolean }).__PF_MOCK__;
  });

  it("shows the words of a note a suggestion would give the Director", async () => {
    fake.on("agent", () => ({ proposals: [{ id: "n1", tool: "give_direction_note", args: { note: "more rain" }, reason: "", status: "pending", actor: "chat", created: 1 }] }));
    render(panel());
    expect(await screen.findByText("Give the Director this note: “more rain”")).toBeInTheDocument();
  });

  it("says plainly where a message goes", () => {
    expect(recipientLine({ provider: "openrouter", name: "OpenRouter", local: false, model: "m" })).toContain("Goes to OpenRouter");
    expect(recipientLine(null)).toContain("AI brain chosen in Settings");
  });
});
