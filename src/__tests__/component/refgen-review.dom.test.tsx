// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";
vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("../../ask", () => ({ ask: vi.fn(async () => true) }));
import { RefGenSheet } from "../../RefGen";
beforeEach(() => { fake.reset(); fake.on("render_catalog", () => []); fake.on("key_status", () => ({ kie: true })); });
afterEach(cleanup);
const state = { candidates: [{ id: "c1", name: "Ada", kind: "character", reason: "redrawn", prompt: "clay", prompt_from: "look", refs: [] }], jobs: [
  { id: "j1", asset_id: "c1", asset_name: "Ada", state: "ready", output: "generations/ada.png" },
  { id: "j2", asset_id: "c2", asset_name: "Other character", state: "ready", output: "generations/other.png" },
] };
it("keeps redraw results and approvals scoped to the selected character, including after use", async () => {
  fake.on("refgen", (a) => a?.action === "estimate" ? { count: 1, usd: 0.05, title: "Image editor" } : state);
  render(<RefGenSheet dir="/project" restyle={["c1"]} onClose={() => {}} onChanged={() => {}} />);
  await screen.findByRole("button", { name: "Inspect Ada at full size" });
  expect(screen.queryByRole("button", { name: /Inspect Other character/ })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Use this" }));
  await waitFor(() => expect(fake.called("refgen").filter((c) => c.args?.action === "status")).toHaveLength(2));
  expect(fake.called("refgen").filter((c) => c.args?.action === "status").every((c) => JSON.stringify(c.args?.data) === JSON.stringify({ restyle: ["c1"] }))).toBe(true);
});
it("explains an unsupported reference model and disables the paid action", async () => {
  fake.on("refgen", (a) => { if (a?.action === "estimate") throw new Error("This model cannot use reference pictures"); return state; });
  render(<RefGenSheet dir="/project" restyle={["c1"]} onClose={() => {}} onChanged={() => {}} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("cannot use reference pictures");
  expect(screen.getByRole("button", { name: "Make 1 picture…" })).toBeDisabled();
});
