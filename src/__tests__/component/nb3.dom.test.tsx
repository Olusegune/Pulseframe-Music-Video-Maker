// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let answer = true;
const ask = vi.fn(async (_m: string, _o?: unknown) => answer);
const nb3 = vi.fn(async (_d: string, action: string, _x?: unknown) => (action === "status" ? { runs: [], ready: true, prices: { mask: "about $0.05", layers: "about $0.15 to $0.30", svg: "unknown" } } : {}));
vi.mock("../../ask", () => ({ ask }));
vi.mock("../../api", () => ({ api: { nb3, mediaUrl: (p: string) => p }, errorText: (e: unknown) => String(e) }));
const { Nb3Tools } = await import("../../Nb3Tools");

beforeEach(() => { answer = true; ask.mockClear(); nb3.mockClear(); });
afterEach(cleanup);
const open = () => render(<Nb3Tools dir="d" shot="S1" image="kf.png" onClose={() => {}} onChanged={() => {}} />);
const sent = () => nb3.mock.calls.filter((c) => c[1] === "run");

describe("Nano Banana 3 tools", () => {
  it("shows the price and sends only after yes", async () => {
    open();
    fireEvent.click(screen.getByRole("radio", { name: "Split into layers" }));
    const go = screen.getByRole("button", { name: "Split into layers" });
    await waitFor(() => expect(go).toBeEnabled());
    answer = false;
    fireEvent.click(go);
    await waitFor(() => expect(ask).toHaveBeenCalledWith(expect.stringContaining("about $0.15 to $0.30"), { ok: "Send and pay" }));
    expect(sent()).toHaveLength(0);
    answer = true;
    fireEvent.click(go);
    await waitFor(() => expect(sent()).toHaveLength(1));
  });
  it("will not change an area before there is a box and a description", () => {
    open();
    expect(screen.getByRole("button", { name: "Change this area" })).toBeDisabled();
  });
});
