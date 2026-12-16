import { describe, expect, it } from "vitest";
import { GROUPS, RECENT_MAX, arrange, groupOf, remember } from "../paletteGroups";

const cmd = (id: string) => ({ id, label: id, run: () => {} });
const ids = ["director", "render", "review", "acting", "lanes", "play", "settings", "workspace-cinema", "something-new"];

describe("the palette's groups", () => {
  it("puts every command in exactly one group, and a workspace or an unknown command is never lost", () => {
    expect(groupOf("render")).toBe("Make and render");
    expect(groupOf("workspace-cinema")).toBe("View and layout");
    expect(groupOf("something-new")).toBe("App");
    const sections = arrange(ids.map(cmd), []);
    expect(sections.flatMap((s) => s.commands.map((c) => c.id)).sort()).toEqual([...ids].sort());
    expect(sections.map((s) => s.title).every((t) => (GROUPS as readonly string[]).includes(t))).toBe(true);
  });
  it("lists the groups in their fixed order and leaves empty ones out", () => {
    const t = arrange(["render", "director"].map(cmd), []).map((s) => s.title);
    expect(t).toEqual(["Ask and direct", "Make and render"]);
  });
  it("shows recent commands first, once each, and drops ones that no longer exist", () => {
    const s = arrange(ids.map(cmd), ["review", "gone", "render"]);
    expect(s[0]).toMatchObject({ title: "Recent" });
    expect(s[0].commands.map((c) => c.id)).toEqual(["review", "render"]);
    expect(s.flatMap((x) => x.commands).filter((c) => c.id === "review")).toHaveLength(1);
  });
  it("remembers the newest first without repeats, capped", () => {
    let r: string[] = [];
    for (const i of ["a", "b", "c", "a", "d", "e", "f"]) r = remember(r, i);
    expect(r).toEqual(["f", "e", "d", "a", "c"]);
    expect(r).toHaveLength(RECENT_MAX);
  });
});
