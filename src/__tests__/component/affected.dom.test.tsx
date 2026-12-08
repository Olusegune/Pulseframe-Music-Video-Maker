// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";

const shot = (id: string, locked = false) => ({ id, picture: null, locked, approved: true, assumed: false });
const library = vi.fn(async (_d: string, action: string) => action === "affected" ? { id: "c1", name: "Mira", current: null, shots: [shot("S1"), shot("S2"), shot("S3", true)] } : {});
vi.mock("../../api", () => ({ api: { library, thumbs: async () => ({}), mediaUrl: (p: string) => p }, errorText: String }));
const { AffectedShots } = await import("../../AffectedShots");
afterEach(cleanup);

describe("shots using an earlier picture", () => {
  it("selects every unlocked shot at once", async () => {
    render(<AffectedShots dir="d" itemId="c1" onClose={() => {}} onChanged={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Select all" }));
    fireEvent.click(screen.getByRole("button", { name: "Use the new picture" }));
    await waitFor(() => expect(library).toHaveBeenCalledWith("d", "adopt", { id: "c1", shots: ["S1", "S2"] }));
  });
});
