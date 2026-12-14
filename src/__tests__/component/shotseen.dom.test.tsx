// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const timeline = vi.fn();
vi.mock("../../api", () => ({ api: { timeline: (...a: unknown[]) => timeline(...a) }, errorText: (e: unknown) => String(e) }));
import { ShotSeen } from "../../ShotSeen";

const hidden = { shot_s: 7.8, seen_s: 2.4, take_s: 5, mostly_hidden: true, lip_synced: false };

describe("ShotSeen", () => {
  beforeEach(() => timeline.mockReset());

  it("says how little of a covered shot is seen and shows the whole take on request", async () => {
    timeline.mockResolvedValueOnce(hidden).mockResolvedValueOnce({ at_s: 12, seconds: 5 });
    const changed = vi.fn();
    render(<ShotSeen dir="d" shotId="S02-01" take="t1" onChanged={changed} />);
    expect((await screen.findByRole("note")).textContent).toContain("Only 2.4 s of this 7.8 s shot is seen");
    fireEvent.click(screen.getByRole("button", { name: "Show the whole take" }));
    await waitFor(() => expect(changed).toHaveBeenCalled());
    expect(timeline).toHaveBeenLastCalledWith("d", "show_whole", { shot: "S02-01" });
  });

  it("offers no button for a sung shot and stays quiet for a shot that is seen", async () => {
    timeline.mockResolvedValueOnce({ ...hidden, lip_synced: true });
    const view = render(<ShotSeen dir="d" shotId="S03-01" take="t1" onChanged={() => {}} />);
    expect(await screen.findByText(/Someone sings in it/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    view.unmount();
    timeline.mockResolvedValueOnce({ ...hidden, mostly_hidden: false });
    const quiet = render(<ShotSeen dir="d" shotId="S04-01" take="t1" onChanged={() => {}} />);
    await waitFor(() => expect(timeline).toHaveBeenCalledTimes(2));
    expect(quiet.container.textContent).toBe("");
  });
});
