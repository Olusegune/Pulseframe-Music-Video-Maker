// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";

const pkg = (target: string, app: string) => ({ path: `C:/p/${app}.xml`, folder: "C:/p", target, app, film: "film.mp4", sequences: 2, shot_clips: 3, missing: [], steps: "File > Import." });
const editorExport = vi.fn(async (_d: string, target: string) => pkg(target, target === "premiere" ? "Premiere Pro" : target === "resolve" ? "DaVinci Resolve" : "After Effects"));
vi.mock("../../api", () => ({ api: { editorExport }, errorText: (e: unknown) => String((e as Error)?.message ?? e) }));
vi.mock("@tauri-apps/plugin-opener", () => ({ revealItemInDir: vi.fn(async () => {}) }));
const { SendToEditor } = await import("../../SendToEditor");
afterEach(() => { cleanup(); editorExport.mockClear(); });

describe("Send to an editor", () => {
  it("has one button for each of the three editors, each using the newest exported film", async () => {
    render(<SendToEditor dir="/p" onClose={() => {}} />);
    for (const [name, target] of [["Premiere Pro", "premiere"], ["DaVinci Resolve", "resolve"], ["After Effects", "aftereffects"]] as const) {
      fireEvent.click(screen.getByRole("button", { name: `Send to ${name}` }));
      await waitFor(() => expect(editorExport).toHaveBeenLastCalledWith("/p", target, undefined, false));
      expect(await screen.findByText(/is ready|are ready/)).toBeTruthy();
    }
  });
  it("sends the separate audio tracks when asked", async () => {
    render(<SendToEditor dir="/p" onClose={() => {}} />);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Send to Premiere Pro" }));
    await waitFor(() => expect(editorExport).toHaveBeenCalledWith("/p", "premiere", undefined, true));
  });
  it("says to export first, and offers to, when there is no film yet", async () => {
    editorExport.mockRejectedValueOnce(new Error("Export the film first (Export, on the left), then send it to your editor."));
    const onExport = vi.fn();
    render(<SendToEditor dir="/p" onClose={() => {}} onExport={onExport} />);
    fireEvent.click(screen.getByRole("button", { name: "Send to Premiere Pro" }));
    fireEvent.click(await screen.findByRole("button", { name: "Export the film…" }));
    expect(onExport).toHaveBeenCalled();
  });
});
