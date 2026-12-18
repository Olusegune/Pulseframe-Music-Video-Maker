// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { VisualDna, type Dna } from "../../VisualDna";
import { fake } from "./backend";

const DNA: Dna = {
  look: { id: "claymation", name: "Claymation", words: "clay" }, bible: { filled: ["palette"], empty: ["lighting"], text: { palette: "ochre" } }, other_looks: { scenes: 1, shots: 0 },
  model: { policy: "locked", baseline: "Nano Banana on kie" }, people: [{ id: "sege", name: "Sege", pictures: 2, in_shots: true, look: "match" }], unnamed_people: ["mira"],
  things: { wardrobe: 1, prop: 0, set: 2 }, style: { anchors: 0, scored: 4, drifting: ["S01-03"], drifting_count: 1, threshold: 7 },
  checklist: [{ id: "look", label: "Look: Claymation", state: "set", hint: "" }, { id: "identity", label: "A reference picture for every person who is in a shot", state: "missing", hint: "No reference picture yet for mira." },
              { id: "drift", label: "Keyframes measured against the look", state: "partial", hint: "1 keyframe(s) score under 7." }],
};
beforeEach(() => { localStorage.clear(); fake.reset(); fake.on("stylebible", () => DNA); });
afterEach(cleanup);

describe("Visual DNA", () => {
  it("opens by itself when something is open, and says what and why", async () => {
    render(<VisualDna dir="/p" />);
    expect(await screen.findByText("2 to look at")).toBeInTheDocument();
    expect(screen.getByText(/No reference picture yet for mira/)).toBeInTheDocument();
    expect(screen.getByText(/Nano Banana on kie/)).toBeInTheDocument();
    expect(screen.getByText(/Sege \(2 pictures\)/)).toBeInTheDocument();
    expect(screen.getByText(/4 keyframes scored, 1 under 7: S01-03/)).toBeInTheDocument();
    expect(fake.called("stylebible")[0].args).toMatchObject({ action: "dna" });
  });
  it("sends the person to the Supervisor, and changes nothing itself", async () => {
    const seen = vi.fn();
    window.addEventListener("pf-open-supervisor", seen);
    render(<VisualDna dir="/p" />);
    await userEvent.click(await screen.findByRole("button", { name: "Review in the Supervisor" }));
    expect(seen).toHaveBeenCalled();
    expect(fake.called("stylebible").every((c) => c.args?.action === "dna")).toBe(true);
  });
  it("says complete and stays closed when nothing is open", async () => {
    fake.on("stylebible", () => ({ ...DNA, checklist: [{ id: "look", label: "Look: Claymation", state: "set", hint: "" }], style: { ...DNA.style, drifting: [], drifting_count: 0 } }));
    render(<VisualDna dir="/p" />);
    expect(await screen.findByText("complete")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Review in the Supervisor" })).toBeNull();
  });
  it("shows nothing when the answer is not a profile", async () => {
    fake.on("stylebible", () => ({ style: { name: "x" } }));
    const { container } = render(<VisualDna dir="/p" />);
    await new Promise((r) => setTimeout(r, 30));
    expect(container).toBeEmptyDOMElement();
  });
});
