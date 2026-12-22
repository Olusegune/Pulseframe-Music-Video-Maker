// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { LockOverride } from "../../LockOverride";
import { fake } from "./backend";

const REFUSED = "The picture-model lock is on (locked): this project's pictures are made with Seedream 5.0 Pro on kie, and GPT Image 2.5 Sunburst on fal would draw shot S03-01 differently. Nothing was sent or charged.";
beforeEach(() => { fake.reset(); fake.on("routing", () => ({})); });
afterEach(cleanup);

const show = (error = REFUSED) => {
  const onAllowed = vi.fn();
  render(<LockOverride dir="/p" error={error} provider="fal" model="openai/x/edit" onAllowed={onAllowed} />);
  return onAllowed;
};

describe("going past the picture lock", () => {
  it("allows the picked model for that shot only, then asks for the price sheet", async () => {
    const onAllowed = show();
    await userEvent.click(screen.getByRole("button", { name: "Use this model for shot S03-01" }));
    expect(fake.called("routing")[0].args).toMatchObject({ action: "set", data: { image_override: { level: "shot", id: "S03-01", provider: "fal", model: "openai/x/edit" } } });
    expect(onAllowed).toHaveBeenCalled();
  });
  it("can open the whole project to any model", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: /any model/ }));
    expect(fake.called("routing")[0].args).toMatchObject({ data: { image_policy: "adaptive" } });
  });
  it("shows nothing for any other error", () => {
    show("The provider took too long to respond.");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
