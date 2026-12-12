// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const STATE = { tracks: [{ id: "T2", role: "broll", order: 1 }, { id: "T3", role: "broll", order: 2 }],
  sources: [{ id: "B01-01", file: "media/a.mp4" }, { id: "B30-01", file: "media/title.png" }],
  clips: [{ id: "C1", track: "T2", source: "B01-01", at_s: 2, seconds: 4, fade_in: 24 }, { id: "C2", track: "T3", source: "B30-01", at_s: 5, seconds: 4 }] };
vi.mock("../../api", () => ({ api: { timeline: () => Promise.resolve(STATE), mediaUrl: (p: string) => p } }));
import { PlayerBroll, cutawayAt } from "../../PlayerBroll";

afterEach(cleanup);

describe("cutaways on the main player", () => {
  it("picks the cutaway at this moment, the top track first, with its fade", () => {
    expect(cutawayAt(STATE, 1)).toBeNull();
    expect(cutawayAt(STATE, 2.5)?.alpha).toBeCloseTo(0.5);
    expect(cutawayAt(STATE, 5.5)?.clip.id).toBe("C2");
    expect(cutawayAt({ ...STATE, tracks: STATE.tracks.map((t) => ({ ...t, visible: false })) }, 3)).toBeNull();
  });
  it("shows the cutaway's video over the shot", async () => {
    render(<PlayerBroll dir="d" time={3} playing={false} />);
    expect((await screen.findByTestId("player-broll")).getAttribute("src")).toBe("d/media/a.mp4");
  });
});
