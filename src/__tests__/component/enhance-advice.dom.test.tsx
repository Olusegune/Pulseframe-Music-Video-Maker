// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EnhanceAdvice, findingLine } from "../../EnhanceAdvice";
import { api } from "../../api";

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

const advice = {
  target: [1920, 1080], measured: 8, compared: true, total_usd: 0.32, unpriced: 1, originals: { kept: 2, missing: ["S03-01"] }, note: "This only advises.",
  findings: [
    { shot: "S02-03", kind: "take", job: "j7", size: [960, 540], problems: ["small"], why: "", factor: 2, tool: { id: "kie-topaz-video", label: "Topaz · video", provider: "kie" }, usd: 0.32, basis: "x", needs_key: false },
    { shot: "S05-01", kind: "keyframe", job: null, size: [1920, 1080], problems: ["soft", "noisy"], why: "", factor: 2, tool: null, usd: null, basis: null, needs_key: true }],
};

describe("the enhancement advice", () => {
  it("measures only when asked, passes the tools that have a key, and says what and at what price", async () => {
    const up = vi.spyOn(api, "upscale").mockResolvedValue({ tools: [{ id: "kie-topaz-video", ready: true }, { id: "fal-seedvr-video", ready: false }] } as never);
    const adv = vi.spyOn(api, "enhanceAdvice").mockResolvedValue(advice as never);
    render(<EnhanceAdvice dir="C:/film" />);
    expect(adv).not.toHaveBeenCalled();                                    // nothing is measured until the button is pressed
    fireEvent.click(screen.getByRole("button", { name: "Look at the shots" }));
    expect(await screen.findByText(/S02-03 \(960×540 take\) is small: Topaz · video at 2×, about \$0.32/)).toBeTruthy();
    expect(screen.getByText(/an upscaler whose key you have not added/)).toBeTruthy();
    expect(screen.getByText(/Published prices add up to about \$0.32, with 1 more priced when you start/)).toBeTruthy();
    expect(screen.getByText(/the original of S03-01 is no longer there/)).toBeTruthy();
    expect(adv).toHaveBeenCalledWith("C:/film", { size: "1920x1080", ready: ["kie-topaz-video"] });
    expect(up).toHaveBeenCalledTimes(1);
  });

  it("hands a shot to the upscale sheet, which shows the price and waits for a click, and sends nothing itself", async () => {
    vi.spyOn(api, "upscale").mockResolvedValue({ tools: [] } as never);
    vi.spyOn(api, "enhanceAdvice").mockResolvedValue(advice as never);
    const opened = vi.fn();
    window.addEventListener("pf-open-upscale", (e) => opened((e as CustomEvent).detail));
    render(<EnhanceAdvice dir="C:/film" />);
    fireEvent.click(screen.getByRole("button", { name: "Look at the shots" }));
    fireEvent.click((await screen.findAllByRole("button", { name: "Choose how…" }))[0]);
    expect(opened).toHaveBeenCalledWith({ kind: "take", shot: "S02-03", job: "j7" });
    expect(api.upscale).not.toHaveBeenCalledWith("C:/film", "run", expect.anything());
  });

  it("says plainly when nothing needs it", async () => {
    vi.spyOn(api, "upscale").mockResolvedValue({ tools: [] } as never);
    vi.spyOn(api, "enhanceAdvice").mockResolvedValue({ ...advice, findings: [], note: "Nothing here needs enhancing." } as never);
    render(<EnhanceAdvice dir="C:/film" />);
    fireEvent.click(screen.getByRole("button", { name: "Look at the shots" }));
    expect(await screen.findByText(/Nothing here needs enhancing/)).toBeTruthy();
    expect(findingLine(advice.findings[0] as never)).toContain("small");
  });
});
