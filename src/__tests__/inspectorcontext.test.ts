import { describe, expect, it } from "vitest";
import { neighbours, sectionTrail, shotTrail } from "../inspectorContext";

describe("the inspector's where-you-are line", () => {
  it("starts at the project and ends at the shot, naming its scene", () => {
    expect(shotTrail({ id: "S03-02", scene: 3 }, { number: 3, heading: "Rooftop" })).toEqual([{ label: "Project", go: "project" }, { label: "Scene 3", go: null }, { label: "S03-02", go: null }]);
    expect(shotTrail({ id: "S04-01", scene: 4 }).map((c) => c.label)).toEqual(["Project", "Scene 4", "S04-01"]);
  });
  it("names a song section by its group, else its label", () => {
    const map = { sections: [{ group: "Verse", label: "Verse 1" }, { group: "", label: "Outro" }] } as never;
    expect(sectionTrail(map, 0).map((c) => c.label)).toEqual(["Project", "Verse"]);
    expect(sectionTrail(map, 1).map((c) => c.label)).toEqual(["Project", "Outro"]);
    expect(sectionTrail(null, 0).map((c) => c.label)).toEqual(["Project", "Section"]);
  });
  it("finds the shots either side, null at the ends and for an unknown shot", () => {
    const shots = [{ id: "A" }, { id: "B" }, { id: "C" }];
    expect(neighbours(shots, "B")).toEqual({ prev: "A", next: "C", at: 2, of: 3 });
    expect(neighbours(shots, "A").prev).toBeNull();
    expect(neighbours(shots, "C").next).toBeNull();
    expect(neighbours(shots, "Z")).toEqual({ prev: null, next: null, at: 0, of: 3 });
  });
});
