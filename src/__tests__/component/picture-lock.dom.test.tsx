// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { PictureLock, type PictureLockStatus } from "../../PictureLock";
import { fake } from "./backend";

const LOCK: PictureLockStatus = {
  policy: "locked", baseline: { provider: "kie", model: "nano/banana", source: "history" }, baseline_label: "Nano Banana on kie",
  policies: [{ id: "locked", label: "Locked", blurb: "One model." }, { id: "controlled", label: "Controlled flexibility", blurb: "Plus a list." }, { id: "adaptive", label: "Adaptive", blurb: "Any model." }],
  overrides: [{ level: "shot", id: "S01-04", provider: "kie", model: "gpt/image", label: "GPT Image on kie" }], allowed: [],
};
beforeEach(() => {
  localStorage.clear(); fake.reset();
  fake.on("routing", (a) => a?.action === "models" ? { video: [], image: [{ label: "GPT Image", provider: "kie", model: "gpt/image" }] }
    : a?.action === "history" ? { rows: [
      { id: "j2", shot: "S01-01", kind: "image", label: "GPT Image on kie", state: "ready", created: 1797000000, cost: 0.04, origin: "an overnight run", lock: "override:shots", changed_model: true, changed_from: "Nano Banana on kie", rejected: false },
      { id: "j1", shot: "S01-01", kind: "image", label: "Nano Banana on kie", state: "ready", created: 1796990000, cost: 0.04, origin: "you, on a screen", lock: "baseline", changed_model: false, changed_from: null, rejected: false }],
      total: 2, changes: 1, duplicates: [{ shot: "S01-01", kind: "image", label: "Nano Banana on kie", jobs: ["j0", "j1"], cost: 0.08 }] }
    : {});
});
afterEach(cleanup);

const open = async (lock = LOCK) => {
  const onChanged = vi.fn(async () => {});
  render(<PictureLock dir="/p" lock={lock} onChanged={onChanged} />);
  await userEvent.click(screen.getByText("Picture look lock"));
  return onChanged;
};

describe("Picture look lock", () => {
  it("says which model every picture is held to, and why", async () => {
    await open();
    expect(screen.getByText(/Pictures are made with/)).toHaveTextContent("Nano Banana on kie");
    expect(screen.getByText(/most of this project's pictures/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Locked/ })).toBeChecked();
  });
  it("changing the policy sends exactly that", async () => {
    const changed = await open();
    await userEvent.click(screen.getByRole("radio", { name: /Adaptive/ }));
    expect(fake.called("routing").slice(-1)[0].args).toMatchObject({ action: "set", data: { image_policy: "adaptive" } });
    expect(changed).toHaveBeenCalled();
  });
  it("lists the exceptions a person made and can stop one", async () => {
    await open();
    expect(screen.getByText(/shot S01-04: GPT Image on kie/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Stop the exception for shot S01-04" }));
    expect(fake.called("routing").slice(-1)[0].args).toMatchObject({ data: { image_override: { level: "shot", id: "S01-04", clear: true } } });
  });
  it("allows another model for one shot only when a shot and a model are chosen", async () => {
    await open();
    const allow = screen.getByRole("button", { name: "Allow" });
    expect(allow).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Which one"), "S01-07");
    await userEvent.selectOptions(await screen.findByLabelText("Model"), "kie|gpt/image");
    await userEvent.click(allow);
    expect(fake.called("routing").slice(-1)[0].args).toMatchObject({ data: { image_override: { level: "shot", id: "S01-07", provider: "kie", model: "gpt/image" } } });
  });
  it("Adaptive has nothing to allow, Controlled can allow a model everywhere", async () => {
    await open({ ...LOCK, policy: "adaptive" });
    expect(screen.queryByText("Allow another model for")).not.toBeInTheDocument();
    cleanup();
    await open({ ...LOCK, policy: "controlled" });
    expect(screen.getByText("Also allowed")).toBeInTheDocument();
    await userEvent.selectOptions(await screen.findByLabelText("Model"), "kie|gpt/image");
    await userEvent.click(screen.getByRole("button", { name: "Allow everywhere" }));
    expect(fake.called("routing").slice(-1)[0].args).toMatchObject({ data: { image_allow: { provider: "kie", model: "gpt/image" } } });
  });
  it("shows the history with who asked, the model change, and a possible double charge", async () => {
    await open();
    await userEvent.click(screen.getByText("Generation history"));
    expect(await screen.findByText(/1 that used a different model/)).toBeInTheDocument();
    const row = screen.getByText("an overnight run").closest("tr")!;
    expect(within(row).getByText(/changed from Nano Banana on kie/)).toBeInTheDocument();
    expect(screen.getByText("Possible double charge")).toBeInTheDocument();
    expect(screen.getByText(/was made twice within minutes \(\$0\.08 in all\)/)).toBeInTheDocument();
  });
  it("shows the engine's refusal in words", async () => {
    fake.on("routing", () => { throw new Error("That model isn't in PULSEFRAME's list."); });
    await open();
    await userEvent.click(screen.getByRole("radio", { name: /Adaptive/ }));
    expect(await screen.findByText(/isn't in PULSEFRAME's list/)).toBeInTheDocument();
  });
});
