import { describe, expect, it } from "vitest";
import { projectStatus, relativeDay } from "../homeInfo";

describe("what Home says about a project", () => {
  it("says where each state stands and what comes next", () => {
    expect(projectStatus({ state: "directed" })).toEqual({ label: "Directed", tone: "good", next: "Next: keyframes, video, then export" });
    expect(projectStatus({ state: "analyzed" })).toMatchObject({ label: "Ready to direct", tone: "good" });
    expect(projectStatus({ state: "new" }).next).toMatch(/Listen to the song/);
  });
  it("does not claim the song is being listened to: an interrupted listen looks the same as a running one", () => {
    const s = projectStatus({ state: "analyzing" });
    expect(s.label).toBe("Song not mapped yet");
    expect(s.label).not.toMatch(/Listening/);
    expect(s.next).toMatch(/finish listening/);
  });
  it("puts a project that is still being set up first, with the step it is at", () => {
    expect(projectStatus({ state: "new", onboarding: { stage: "lyrics" } })).toEqual({ label: "Setup · Lyrics", tone: "setup", next: "Finish setting up the project" });
    expect(projectStatus({ state: "directed", onboarding: { stage: "done" } }).label).toBe("Directed");
    expect(projectStatus({ state: "new", onboarding: { stage: "weird" } }).label).toBe("Setup · in progress");
  });
  it("shows a show as it is, and any other state without breaking", () => {
    expect(projectStatus({ state: "Show · 4 items" })).toMatchObject({ label: "Show · 4 items", next: "Open the show" });
    expect(projectStatus({ state: "something-new" }).next).toBe("Open it to carry on");
  });
});

describe("when it was last touched", () => {
  const now = new Date(2026, 9, 19, 14, 30);                       // 19 Oct 2026, 14:30
  const at = (y: number, m: number, d: number, h = 9) => new Date(y, m, d, h).getTime() / 1000;
  it("says today, yesterday and days ago by calendar day, not by hours", () => {
    expect(relativeDay(at(2026, 9, 19, 0), now)).toBe("Today");
    expect(relativeDay(at(2026, 9, 18, 23), now)).toBe("Yesterday");
    expect(relativeDay(at(2026, 9, 16), now)).toBe("3 days ago");
    expect(relativeDay(at(2026, 9, 13), now)).toBe("6 days ago");
  });
  it("gives the date after a week, and never a negative day", () => {
    expect(relativeDay(at(2026, 9, 6), now)).toBe(new Date(2026, 9, 6, 9).toLocaleDateString());
    expect(relativeDay(at(2026, 9, 25), now)).toBe("Today");       // a clock a little ahead
  });
});
