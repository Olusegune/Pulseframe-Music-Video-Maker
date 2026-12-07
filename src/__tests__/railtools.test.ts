import { describe, expect, it } from "vitest";
import { GROUPS, GROUP_FOR, PHASE_CAPTION, TOOLS_FOR, TOOL_ORDER, WITHOUT_PLAN, groupOf, phaseOf, railGroups, railLayout, type Phase } from "../railTools";

describe("the Studio's left rail", () => {
  it("shows only what works before there is a plan, and nothing under More", () => {
    const r = railLayout({ hasPlan: false, phase: "keyframes" });
    expect(r.shown).toEqual(["directions", "art"]);
    expect(r.more).toEqual([]);
    expect(r.caption).toBe("Plan");
  });

  it("follows the golden path's next step", () => {
    expect(phaseOf("song")).toBe("plan");
    expect(phaseOf("plan")).toBe("plan");
    expect(phaseOf("keyframes")).toBe("keyframes");
    expect(phaseOf("video")).toBe("video");
    expect(phaseOf("export")).toBe("export");
    expect(phaseOf(null)).toBe("export");
  });

  it("shows the tools of the current step and keeps every other tool under More, in the usual order", () => {
    const r = railLayout({ hasPlan: true, phase: "keyframes" });
    expect(r.shown).toEqual(TOOLS_FOR.keyframes);
    expect(r.caption).toBe("Keyframes");
    expect(r.more).toEqual(TOOL_ORDER.filter((t) => !TOOLS_FOR.keyframes.includes(t)));
  });

  it("never loses a tool: shown and More together are every tool, once", () => {
    for (const phase of Object.keys(TOOLS_FOR) as Phase[]) {
      const r = railLayout({ hasPlan: true, phase });
      expect([...r.shown, ...r.more].sort()).toEqual([...TOOL_ORDER].sort());
      expect(new Set([...r.shown, ...r.more]).size).toBe(TOOL_ORDER.length);
    }
  });

  it("keeps the rail short: at most five tools for a step", () => {
    for (const phase of Object.keys(TOOLS_FOR) as Phase[]) expect(railLayout({ hasPlan: true, phase }).shown.length).toBeLessThanOrEqual(5);
  });

  it("brings forward a tool the guide recommends for now (voices, dance) without dropping the rest", () => {
    const r = railLayout({ hasPlan: true, phase: "keyframes", promote: "voices" });
    expect(r.shown).toEqual([...TOOLS_FOR.keyframes, "voices"]);
    expect(r.more).not.toContain("voices");
    expect(railLayout({ hasPlan: true, phase: "keyframes", promote: "art" }).shown).toEqual(TOOLS_FOR.keyframes);       // already there: not twice
    expect(railLayout({ hasPlan: false, phase: "plan", promote: "voices" }).shown).toEqual(["directions", "art"]);       // cannot work yet: not offered
  });

  it("every step has a caption and every tool a place", () => {
    for (const phase of Object.keys(TOOLS_FOR) as Phase[]) expect(PHASE_CAPTION[phase].length).toBeGreaterThan(2);
    expect(WITHOUT_PLAN.every((t) => TOOL_ORDER.includes(t))).toBe(true);
    for (const t of TOOL_ORDER) expect(Object.values(TOOLS_FOR).some((l) => l.includes(t)) || t === "ai" || t === "watch" || t === "performance" || t === "presets" || t === "dance" || t === "instruments" || t === "motion" || t === "dstyle" || t === "chat" || t === "film" || t === "voices" || t === "spoken" || t === "directions", t).toBe(true);
  });
});

describe("the rail's four groups", () => {
  it("are Plan, Cast, Shots and Finish, and hold every tool exactly once", () => {
    expect(GROUPS.map((g) => g.label)).toEqual(["Plan", "Cast", "Shots", "Finish"]);
    const all = GROUPS.flatMap((g) => g.tools);
    expect([...all].sort()).toEqual([...TOOL_ORDER].sort());
    expect(new Set(all).size).toBe(TOOL_ORDER.length);
    expect(groupOf("voices")).toBe("cast");
    expect(groupOf("grade")).toBe("finish");
  });

  it("offer only the tools that work before there is a plan, and only the Plan group", () => {
    const g = railGroups({ hasPlan: false, phase: "export" });
    expect(g.map((x) => x.id)).toEqual(["plan"]);
    expect(g[0].tools).toEqual(WITHOUT_PLAN);
    expect(g[0].current).toBe(true);
  });

  it("mark one group for the film's next step, and offer every tool once there is a plan", () => {
    for (const phase of Object.keys(TOOLS_FOR) as Phase[]) {
      const g = railGroups({ hasPlan: true, phase });
      expect(g.flatMap((x) => x.tools).sort()).toEqual([...TOOL_ORDER].sort());
      expect(g.filter((x) => x.current).map((x) => x.id)).toEqual([GROUP_FOR[phase]]);
    }
    expect(railGroups({ hasPlan: true, phase: "export" }).find((x) => x.id === "finish")?.current).toBe(true);
  });

  it("also mark the group of a tool the guide recommends for now", () => {
    expect(railGroups({ hasPlan: true, phase: "export", promote: "voices" }).filter((x) => x.current).map((x) => x.id)).toEqual(["cast", "finish"]);
    expect(railGroups({ hasPlan: false, phase: "plan", promote: "voices" }).map((x) => x.id)).toEqual(["plan"]);
  });
});
