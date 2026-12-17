// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useState } from "react";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { FormatRow } from "../../FormatRow";
import type { Manifest } from "../../api";

const MANIFEST = { model: "gemini-3-pro-image", title: "Nano Banana Pro", roles: {}, inputs: [{ name: "image_size", type: "string", enum: ["1K", "2K", "4K"], default: "1K" }] } as unknown as Manifest;
const onFrame = vi.fn();
function Harness() {
  const [pins, setPins] = useState<Record<string, unknown>>({});
  return <FormatRow manifest={MANIFEST} auto={{ image_size: "2K" }} pins={pins} setPins={setPins} frame="16:9" quality="standard" kind="image" onFrame={onFrame} />;
}
afterEach(cleanup);

describe("Picture detail", () => {
  it("shows what would be sent, and can become the default for every picture", async () => {
    render(<Harness />);
    expect(screen.getByRole("button", { name: "2K" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText(/for every picture/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "4K" }));
    expect(screen.getByRole("button", { name: "4K" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Use 4K for every picture" }));
    expect(onFrame).toHaveBeenCalledWith("picture_size", "4K");
  });
});
