// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake, fakeCore } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("../../Routing", () => ({ LocalModelsPanel: () => <div>local models panel</div> }));      // a big panel of its own, with its own tests
vi.mock("../../Updates", () => ({ UpdateRow: () => <div>update row</div> }));

import { Settings } from "../../Settings";

void fakeCore;
const keys = (over: Record<string, boolean> = {}) => ({ openai: false, fal: false, kie: false, google: false, elevenlabs: false, openrouter: false, ...over });

beforeEach(() => {
  fake.reset();
  fake.on("key_status", () => keys({ kie: true, openrouter: true }));
  fake.on("providers", () => ({ providers: [], comfyui: { connected: false, workflows: [], url: "" } }));
  fake.on("diagnostics", () => ({ providers: [] }));
  fake.on("ai_brain", () => ({ provider: "ollama", base_url: "http://127.0.0.1:11434/v1", model: "", vision_model: "" }));
});
afterEach(cleanup);

describe("Settings", () => {
  it("opens on Accounts and says which of the keys you need are connected", async () => {
    render(<Settings onClose={() => {}} />);
    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Accounts", selected: true })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/Pictures and video: Kie\.ai connected/)).toBeInTheDocument());
    expect(screen.getByText(/Planning your film: OpenRouter connected/)).toBeInTheDocument();
    expect(screen.getByText("How many keys do you need?")).toBeInTheDocument();
  });

  it("switches tab with a click, and with the arrow keys, Home and End", async () => {
    const user = userEvent.setup();
    render(<Settings onClose={() => {}} />);
    await user.click(screen.getByRole("tab", { name: "This computer" }));
    expect(screen.getByRole("tab", { name: "This computer", selected: true })).toBeInTheDocument();
    expect(await screen.findByText("local models panel")).toBeInTheDocument();
    expect(screen.queryByText("How many keys do you need?")).not.toBeInTheDocument();

    screen.getByRole("tab", { name: "This computer" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Updates", selected: true })).toHaveFocus();
    await user.keyboard("{ArrowRight}");                       // wraps round
    expect(screen.getByRole("tab", { name: "Accounts", selected: true })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Updates", selected: true })).toBeInTheDocument();
    await user.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "Accounts", selected: true })).toBeInTheDocument();
  });

  it("only the selected tab can be reached with Tab (roving tabindex)", () => {
    render(<Settings onClose={() => {}} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.getAttribute("tabindex"))).toEqual(["0", "-1", "-1", "-1"]);
  });

  it("saves a key through the backend and clears the field", async () => {
    const user = userEvent.setup();
    fake.on("set_key", () => null);
    render(<Settings onClose={() => {}} />);
    const field = await screen.findByLabelText(/Google Gemini/);
    await user.type(field, "AIza-test-key");
    await user.click(screen.getAllByRole("button", { name: "Save" })[2]);      // Kie, fal, Google: the third
    await waitFor(() => expect(fake.called("set_key")).toHaveLength(1));
    expect(fake.called("set_key")[0].args).toEqual({ provider: "google", key: "AIza-test-key" });
    expect(field).toHaveValue("");
  });

  it("shows a plain message, not a raw error, when the engine's answer is empty", async () => {
    fake.on("diagnostics", () => null);
    render(<Settings onClose={() => {}} />);
    await waitFor(() => expect(fake.called("diagnostics").length).toBeGreaterThan(0));
    expect(screen.queryByText(/TypeError|Cannot read properties/)).not.toBeInTheDocument();
  });

  it("Escape closes it", async () => {
    const user = userEvent.setup();
    const close = vi.fn();
    render(<Settings onClose={close} />);
    await user.keyboard("{Escape}");
    expect(close).toHaveBeenCalled();
  });
});
