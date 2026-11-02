import { describe, expect, it } from "vitest";
import { historyFor, stepLine, toolWords, waiting } from "../chatView";
import type { ChatStep } from "../api";

describe("chat view", () => {
  it("puts a tool name in words", () => { expect(toolWords("set_director_style")).toBe("set director style"); });

  it("describes each kind of step, and says a render spends nothing until you answer", () => {
    expect(stepLine({ tool: "project_summary", status: "done" })).toBe("Did: project summary");
    expect(stepLine({ tool: "set_director_style", status: "proposed", proposal: "p" })).toBe("Proposed: set director style. Waiting for you");
    expect(stepLine({ tool: "render_shots", status: "proposed", cost: { usd: 1.234 } })).toContain("about $1.23");
    expect(stepLine({ tool: "render_shots", status: "proposed", cost: { usd: 1.234 } })).toContain("nothing is rendered or spent until you say so");
    expect(stepLine({ tool: "render_shots", status: "proposed", cost: null })).toContain("price shown when you review");
    expect(stepLine({ tool: "set_take_window", status: "refused", detail: "No such shot." })).toBe("Could not set take window: No such shot.");
  });

  it("counts only the steps waiting for you", () => {
    const steps: ChatStep[] = [{ tool: "a", status: "done" }, { tool: "b", status: "proposed" }, { tool: "c", status: "refused" }, { tool: "d", status: "proposed" }];
    expect(waiting(steps)).toBe(2);
    expect(waiting([])).toBe(0);
  });

  it("sends back only the last few non-empty turns", () => {
    const turns = Array.from({ length: 14 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: i === 3 ? "  " : `m${i}` }));
    const h = historyFor(turns);
    expect(h).toHaveLength(10);
    expect(h.some((t) => !t.content.trim())).toBe(false);
    expect(h[h.length - 1].content).toBe("m13");
  });
});
