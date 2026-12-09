// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const elevate = vi.fn();
vi.mock("../../api", () => ({ api: { elevate: (...a: unknown[]) => elevate(...a) }, errorText: (e: unknown) => String(e) }));
import { ElevateSheet } from "../../ElevateSheet";

const PLAN = { id: "p1", base: "x", advised: false, summary: "", motif: "", items: [
  { id: "001", group: "flashes", shots: ["S01-01"], what: "4 one-beat flashes", why: "Builds.", op: {} },
  { id: "002", group: "ending", shots: ["S09-01"], what: "End on the picture of S01-01", why: "Complete.", op: {} }] };
const QUOTE = { recipient: "OpenAI", model: "m", pictures: 8, usd: 0.07, local: false, code: "c0de", sends: "8 small copies." };

beforeEach(() => {
  elevate.mockReset();
  elevate.mockImplementation((_d: string, action: string) => Promise.resolve(
    action === "plan" || action === "ask" ? PLAN : action === "look" ? QUOTE : action === "apply" ? { id: "p1", applied: 1, skipped: [] } : { undone: true }));
});
afterEach(cleanup);
const calls = () => elevate.mock.calls.map((c) => c[1]);

describe("Elevate my film", () => {
  it("applies only what is ticked, and one button undoes it", async () => {
    render(<ElevateSheet dir="d" onClose={() => {}} />);
    await screen.findByText("4 one-beat flashes");
    fireEvent.click(screen.getByRole("checkbox", { name: /4 one-beat flashes/ }));
    fireEvent.click(screen.getByRole("button", { name: "Apply 1 change" }));
    fireEvent.click(await screen.findByRole("button", { name: "Undo all of it" }));
    await screen.findByText("Put back as it was.");
    expect(elevate).toHaveBeenCalledWith("d", "apply", { id: "p1", only: ["002"] });
    expect(elevate).toHaveBeenCalledWith("d", "undo", { id: "p1" });
  });

  it("sends nothing to the AI until the price is shown and confirmed", async () => {
    render(<ElevateSheet dir="d" onClose={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ask the AI director…" }));
    await screen.findByText(/About \$0\.07/);
    expect(calls()).not.toContain("ask");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(calls()).not.toContain("ask");
    fireEvent.click(screen.getByRole("button", { name: "Ask the AI director…" }));
    fireEvent.click(await screen.findByRole("button", { name: "Send and pay" }));
    await waitFor(() => expect(elevate).toHaveBeenCalledWith("d", "ask", { confirm: "c0de" }));
  });
});
