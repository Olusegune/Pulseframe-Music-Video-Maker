// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor, within } from "@testing-library/react";

const row = (over: Record<string, unknown>) => ({ provider: "fal", model: "m", title: "M", family: "wan", label: "Wan", new: false, known: true, price_usd: null, cheap: false, ...over });
const found = {
  new: 2, newer: 1, cheap: 0, checked: 1760000000, cheap_usd: 0.4, notes: [],
  local: { reachable: false, installed: [], advice: "ComfyUI is not running." },
  cloud: [row({ model: "kling/v4.5-preview/image-to-video", title: "Kling 4.5 Preview Image to Video", family: "kling", label: "Kling", new: true, known: false, flagship: true, newer: true }),
          row({ model: "sand-ai/magi-2/image-to-video", title: "Magi 2 Image to Video", family: "magi", label: "Magi", new: true, known: false, flagship: true }),
          row({ model: "wan/3-0-video", title: "Wan 3.0 Video", provider: "kie", price_usd: 0.35, cheap: true })],
};
const discover = vi.fn(async () => found);
const routing = vi.fn(async () => ({}));
vi.mock("../../api", () => ({ api: { discover, routing }, errorText: (e: unknown) => (e instanceof Error ? e.message : String(e)) }));
const { NewModelsSheet } = await import("../../NewModels");
afterEach(() => { cleanup(); discover.mockClear(); routing.mockClear(); });

describe("New and cheap models sheet", () => {
  it("marks a newer Kling and a Magi as flagship, with no price until you render, and tags only what applies", async () => {
    render(<NewModelsSheet dir="/p" onClose={() => {}} />);
    const kling = (await screen.findByText("Kling 4.5 Preview Image to Video")).closest(".nm-row") as HTMLElement;
    expect(within(kling).getByText("Newer version")).toBeTruthy();
    expect(within(kling).getByText("New")).toBeTruthy();
    expect(within(kling).getByText(/Flagship: check the price/)).toBeTruthy();
    expect(within(kling).getByText(/price shown before you render/)).toBeTruthy();
    const magi = screen.getByText("Magi 2 Image to Video").closest(".nm-row") as HTMLElement;
    expect(within(magi).queryByText("Newer version")).toBeNull();
    expect(within(magi).getByText(/Flagship/)).toBeTruthy();
    const wan = screen.getByText("Wan 3.0 Video").closest(".nm-row") as HTMLElement;
    expect(within(wan).queryByText(/Flagship/)).toBeNull();
    expect(within(wan).getByText("Cheap")).toBeTruthy();
    expect(screen.getByRole("status", { name: "" }).textContent).toMatch(/1 newer than the version PULSEFRAME uses/);
  });
  it("choosing a model only pins it for this project: it renders nothing", async () => {
    render(<NewModelsSheet dir="/p" onClose={() => {}} />);
    const kling = (await screen.findByText("Kling 4.5 Preview Image to Video")).closest(".nm-row") as HTMLElement;
    fireEvent.click(within(kling).getByRole("button", { name: "Use for this project" }));
    await waitFor(() => expect(routing).toHaveBeenCalledTimes(1));
    expect(routing).toHaveBeenCalledWith("/p", "set", { pin: { kind: "video", provider: "fal", model: "kling/v4.5-preview/image-to-video" } });
    expect(await screen.findByText(/is now this project's video model/)).toBeTruthy();
  });
});
