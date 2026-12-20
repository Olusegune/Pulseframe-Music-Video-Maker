// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));
const pickFile = vi.fn();
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: (...a: unknown[]) => pickFile(...a), save: vi.fn() }));

import { ShotRefs } from "../../ShotRefs";
import type { BoardShot, Library } from "../../api";
import { fake } from "./backend";

const shot = { id: "S01-02", references: [] } as unknown as BoardShot;
const empty = { items: [], assign: { project: [], scenes: {}, shots: {} } } as unknown as Library;
const withPose = { items: [{ id: "pose-S01-02", kind: "style", name: "Pose for S01-02", files: ["assets/refs/pose-abc.png"] }], assign: { project: [], scenes: {}, shots: {} } } as unknown as Library;
let sent: { action: string; data: unknown }[] = [];
beforeEach(() => { localStorage.clear(); fake.reset(); sent = []; pickFile.mockReset(); fake.on("library", (args) => { const a = args as { action: string; data: unknown }; sent.push({ action: a.action, data: a.data }); return {}; }); });
afterEach(cleanup);

describe("pose picture for one shot", () => {
  it("attaches the chosen picture to this shot only, then asks the screen to reload", async () => {
    pickFile.mockResolvedValue("C:/poses/guard.png");
    const changed = vi.fn(); const u = userEvent.setup();
    const { container } = render(<ShotRefs dir="/p" shot={shot} library={empty} thumbs={{}} want={vi.fn()} onChanged={changed} />);
    (container.querySelector("details") as HTMLDetailsElement).open = true;
    await u.click(screen.getByRole("button", { name: "Add a pose picture…" }));
    expect(pickFile.mock.calls[0][0].filters[0].extensions).toEqual(["png", "jpg", "jpeg", "webp"]);
    expect(sent).toEqual([{ action: "pose_attach", data: { shot: "S01-02", file: "C:/poses/guard.png" } }]);
    expect(changed).toHaveBeenCalled();
  });
  it("does nothing when the dialog is cancelled", async () => {
    pickFile.mockResolvedValue(null);
    const u = userEvent.setup();
    render(<ShotRefs dir="/p" shot={shot} library={empty} thumbs={{}} want={vi.fn()} onChanged={vi.fn()} />);
    await u.click(screen.getByRole("button", { name: "Add a pose picture…" }));
    expect(sent).toEqual([]);
  });
  it("shows the attached picture, counts it, and can take it away", async () => {
    const u = userEvent.setup();
    render(<ShotRefs dir="/p" shot={shot} library={withPose} thumbs={{}} want={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByText("1 on")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change pose picture…" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Remove" }));
    expect(sent).toEqual([{ action: "pose_remove", data: { shot: "S01-02" } }]);
  });
  it("says that nothing is rendered or charged", () => {
    render(<ShotRefs dir="/p" shot={shot} library={empty} thumbs={{}} want={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByText(/Nothing is rendered or charged/)).toBeInTheDocument();
  });
});
