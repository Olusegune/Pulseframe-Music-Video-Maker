// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }) }));

import { BackupsSheet } from "../../Backups";

const B = (name: string, at: number, reason: string) => ({ name, at, reason, files: ["project.json"] });
const calls = (action: string) => fake.called("backups").filter((c) => c.args?.action === action);
const open = (onRestored = vi.fn(), onClose = vi.fn()) => { render(<BackupsSheet dir="C:\\p\\Song" onClose={onClose} onRestored={onRestored} />); return { onRestored, onClose }; };

const confirm = async () => { const dlg = await screen.findByRole("alertdialog"); await userEvent.click(within(dlg).getAllByRole("button").find((b) => !/cancel/i.test(b.textContent ?? ""))!); };

beforeEach(() => { fake.reset(); });
afterEach(cleanup);

describe("restore from backup", () => {
  it("lists the backups with what made each, and says so when there are none", async () => {
    fake.on("backups", () => ({ backups: [B("b1", 1700000000, "auto"), B("b2", 1700000600, "before restore"), B("b3", 1700001200, "saved")] }));
    open();
    expect(await screen.findAllByRole("button", { name: "Restore" })).toHaveLength(3);
    expect(screen.getByText(/Automatic/)).toBeInTheDocument();
    expect(screen.getByText(/Before a restore/)).toBeInTheDocument();
    expect(screen.getByText(/Saved/)).toBeInTheDocument();
    cleanup(); fake.reset(); fake.on("backups", () => ({ backups: [] }));
    open();
    expect(await screen.findByText(/No backups yet/)).toBeInTheDocument();
  });

  it("asks first, and a no restores nothing", async () => {
    fake.on("backups", () => ({ backups: [B("b1", 1700000000, "auto")] }));
    const { onRestored } = open();
    await userEvent.click(await screen.findByRole("button", { name: "Restore" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/backed up first, so you can undo this/);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(calls("restore")).toHaveLength(0);
    expect(onRestored).not.toHaveBeenCalled();
  });

  it("restores the chosen one by name and tells the screen to reload", async () => {
    fake.on("backups", (a) => (a?.action === "restore" ? { ok: true } : { backups: [B("b1", 1700000000, "auto"), B("b2", 1700000600, "saved")] }));
    const { onRestored } = open();
    const row = (await screen.findAllByRole("listitem"))[1];
    await userEvent.click(within(row).getByRole("button", { name: "Restore" }));
    await confirm();
    await waitFor(() => expect(onRestored).toHaveBeenCalledTimes(1));
    expect(calls("restore")).toHaveLength(1);
    expect(calls("restore")[0].args?.name).toBe("b2");
  });

  it("shows a failed restore in words and lets you try again", async () => {
    fake.on("backups", (a) => { if (a?.action === "restore") throw new Error("That backup is damaged."); return { backups: [B("b1", 1700000000, "auto")] }; });
    const { onRestored } = open();
    await userEvent.click(await screen.findByRole("button", { name: "Restore" }));
    await confirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(/damaged/);
    expect(onRestored).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Restore" })).toBeEnabled();
  });
});
