// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useState } from "react";

const dialogOpen = vi.hoisted(() => vi.fn());
const reveal = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: dialogOpen }));
vi.mock("@tauri-apps/plugin-opener", () => ({ revealItemInDir: reveal, openUrl: vi.fn() }));

import { ExportSheet, OutputDetails } from "../../Export";
import { fake } from "./backend";

const PRESET = { label: "YouTube", w: 1920, h: 1080 };

function Harness({ start = null, dir = "C:\\Users\\you\\Film.pulseframe" }: { start?: string | null; dir?: string }) {
  const [folder, setFolder] = useState<string | null>(start);
  const [name, setName] = useState("");
  return <OutputDetails dir={dir} title="Exit Plan" duration={191.4} draft={false} preset={PRESET} size={null} folder={folder} onFolder={setFolder} name={name} onName={setName} />;
}

beforeEach(() => { dialogOpen.mockReset(); reveal.mockReset(); reveal.mockResolvedValue(undefined); });
afterEach(cleanup);

describe("Export: where the film goes and what it is called", () => {
  it("starts with the project's exports folder and the usual name", () => {
    render(<Harness />);
    expect(screen.getByText("C:\\Users\\you\\Film.pulseframe\\exports")).toBeInTheDocument();
    expect(screen.getByText(/Usually: Exit Plan - YouTube - date time\.mp4/)).toBeInTheDocument();
    expect(screen.queryByText("Use the project's folder")).not.toBeInTheDocument();
  });

  it("Choose… takes the folder from the picker, and a link goes back to the project's folder", async () => {
    dialogOpen.mockResolvedValue("D:\\Videos\\Finals");
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Choose…" }));
    expect(await screen.findByText("D:\\Videos\\Finals")).toBeInTheDocument();
    expect(dialogOpen).toHaveBeenCalledWith(expect.objectContaining({ directory: true }));
    await user.click(screen.getByRole("button", { name: "Use the project's folder" }));
    expect(screen.getByText("C:\\Users\\you\\Film.pulseframe\\exports")).toBeInTheDocument();
  });

  it("keeps the folder when the picker is cancelled or fails", async () => {
    const user = userEvent.setup();
    dialogOpen.mockResolvedValueOnce(null);
    render(<Harness start={"E:\\Keep"} />);
    await user.click(screen.getByRole("button", { name: "Choose…" }));
    dialogOpen.mockRejectedValueOnce(new Error("no dialog"));
    await user.click(screen.getByRole("button", { name: "Choose…" }));
    await waitFor(() => expect(dialogOpen).toHaveBeenCalledTimes(2));
    expect(screen.getByText("E:\\Keep")).toBeInTheDocument();
  });

  it("says what a typed name will become, as it is typed", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const box = screen.getByLabelText("File name");
    await user.type(box, "Final: cut?");
    expect(screen.getByText(/Saved as Final cut\.mp4 \(some characters are not allowed in file names\)/)).toBeInTheDocument();
    expect(screen.getByText(/nothing is replaced/)).toBeInTheDocument();
    await user.clear(box);
    await user.type(box, "???");
    expect(screen.getByText(/Nothing usable here/)).toBeInTheDocument();
  });

  it("Show folder falls back to the project when the exports folder is not there yet", async () => {
    reveal.mockRejectedValueOnce(new Error("no such folder")).mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Show folder" }));
    await waitFor(() => expect(reveal).toHaveBeenCalledTimes(2));
    expect(reveal.mock.calls[0][0]).toBe("C:\\Users\\you\\Film.pulseframe\\exports");
    expect(reveal.mock.calls[1][0]).toBe("C:\\Users\\you\\Film.pulseframe");
  });
});

describe("Export: the film made before", () => {
  it("still offers the editors after the window has been closed and opened again", async () => {
    fake.reset();
    fake.on("editor_export", (a) => a?.action === "last" ? { path: "D:\\Videos\\final.mp4", name: "final.mp4", made_at: 1797000000 }
      : { target: "resolve", app: "DaVinci Resolve", path: "D:\\x.xml", steps: "Import it.", shot_clips: 2, cutaway_clips: 0, sequences: 2, missing: [], film: "final.mp4" });
    render(<ExportSheet dir="/p" shots={2} rendered={2} onClose={() => {}} />);
    await userEvent.click(await screen.findByRole("tab", { name: "Hand off" }));
    const card = await screen.findByRole("region", { name: "Your last film" });
    expect(card).toHaveTextContent("final.mp4");
    for (const name of ["Send to Premiere Pro", "Send to DaVinci Resolve", "Send to After Effects"]) expect(within(card).getByRole("button", { name })).toBeEnabled();
    await userEvent.click(within(card).getByRole("button", { name: "Send to DaVinci Resolve" }));
    expect(await within(card).findByText(/Import file for DaVinci Resolve is ready/)).toBeInTheDocument();
    expect(fake.called("editor_export").slice(-1)[0].args).toMatchObject({ action: "package", data: { target: "resolve", film: "D:\\Videos\\final.mp4" } });
  });
});
