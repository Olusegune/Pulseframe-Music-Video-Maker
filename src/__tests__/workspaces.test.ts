import { describe, expect, it } from "vitest";
import { MAX_SAVED, WORKSPACES, WORKSPACE_IDS, activeWorkspace, deleteLayout, readSaved, saveLayout, timelineState } from "../workspaces";

const mem = (init?: string) => { const m = new Map<string, string>(); if (init) m.set("pf-workspaces", init); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const cur = (o: Partial<{ inspector: boolean; assistant: boolean; timeline: "hidden" | "compact" | "full"; director: boolean }> = {}) => ({ inspector: true, assistant: false, timeline: "full" as const, director: false, ...o });

describe("workspaces", () => {
  it("has the four named workspaces and only Director sets the mode", () => {
    expect(WORKSPACE_IDS).toEqual(["studio", "cinema", "editing", "director"]);
    expect(WORKSPACES.director.layout.director).toBe(true);
    for (const id of ["studio", "cinema", "editing"] as const) expect(WORKSPACES[id].layout.director).toBeUndefined();
  });
  it("recognises the current panels as a workspace, ignoring the mode unless the workspace names one", () => {
    expect(activeWorkspace(cur())).toBe("studio");
    expect(activeWorkspace(cur({ director: true }))).toBe("studio");     // Studio leaves the mode alone, so it matches either way
    expect(activeWorkspace(cur({ inspector: false, timeline: "compact" }))).toBe("cinema");
    expect(activeWorkspace(cur({ inspector: false }))).toBe("editing");
    expect(activeWorkspace(cur({ assistant: true }))).toBeNull();
    expect(activeWorkspace(cur({ timeline: "hidden" }))).toBeNull();
  });
  it("says how the timeline is shown", () => {
    expect(timelineState(false, true)).toBe("hidden");
    expect(timelineState(true, true)).toBe("compact");
    expect(timelineState(true, false)).toBe("full");
  });
});

describe("saved layouts", () => {
  const l = { inspector: false, assistant: true, timeline: "compact" as const };
  it("saves under a name, replaces the same name, and deletes", () => {
    const st = mem();
    const a = saveLayout("Colour pass", l, st);
    expect(a).toHaveLength(1);
    expect(saveLayout("colour PASS", { ...l, inspector: true }, st)).toHaveLength(1);
    expect(readSaved(st)[0].layout.inspector).toBe(true);
    expect(deleteLayout(readSaved(st)[0].id, st)).toEqual([]);
  });
  it("ignores an empty name, stops at the limit, and drops damaged entries", () => {
    const st = mem();
    expect(saveLayout("   ", l, st)).toEqual([]);
    for (let i = 0; i < MAX_SAVED + 3; i++) saveLayout(`L${i}`, l, st);
    expect(readSaved(st)).toHaveLength(MAX_SAVED);
    expect(readSaved(mem(JSON.stringify([{ id: "x", name: "ok", layout: l }, { id: "y", name: "bad", layout: { inspector: "yes" } }, 5, null])))).toHaveLength(1);
    expect(readSaved(mem("not json"))).toEqual([]);
  });
});
