import { describe, expect, it } from "vitest";
import { latestJobs } from "../Render";
import type { Job } from "../api";

const job = (id: string, created: number, state: string, kind = "video") => ({ id, shot_id: "S1", plan: "p", state, kind, created }) as unknown as Job;
const pick = (...jobs: Job[]) => latestJobs(jobs, "p").get("S1")?.id;

describe("the take a shot shows", () => {
  it("keeps the finished video when a later lip-sync fails, whatever order the jobs arrive in", () => {
    expect(pick(job("take", 1, "ready"), job("lips", 2, "failed", "lipsync"))).toBe("take");
    expect(pick(job("lips", 2, "failed", "lipsync"), job("take", 1, "ready"))).toBe("take");
  });
  it("says failed when there is no video at all", () => {
    expect(pick(job("a", 1, "failed"), job("b", 2, "failed"))).toBe("b");
  });
  it("shows a newer attempt while it is being made", () => {
    expect(pick(job("take", 1, "ready"), job("next", 2, "submitted"))).toBe("next");
  });
});
