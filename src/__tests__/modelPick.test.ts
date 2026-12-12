// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { pickedModel, readPick, savePick, usablePick } from "../modelPick";

describe("the video model a person picked", () => {
  beforeEach(() => localStorage.clear());
  it("is kept for the project, so the next shot starts from it", () => {
    savePick("/p/a", "kie", "happywan/video");
    expect(readPick("/p/a")).toEqual({ provider: "kie", model: "happywan/video" });
    expect(readPick("/p/b")).toBeNull();
  });
  it("is forgotten when the person goes back to automatic", () => {
    savePick("/p/a", "kie", "happywan/video");
    savePick("/p/a", "kie", "");
    expect(readPick("/p/a")).toBeNull();
  });
  it("is not used when its provider has no key any more", () => {
    savePick("/p/a", "fal", "fal-ai/x");
    expect(usablePick("/p/a", (p) => p === "kie")).toBeNull();
    expect(usablePick("/p/a", (p) => p === "fal")).toEqual({ provider: "fal", model: "fal-ai/x" });
  });
  it("gives the latest pick for that service, not one read earlier", () => {
    savePick("/p/a", "kie", "first/model");
    savePick("/p/a", "kie", "second/model");
    expect(pickedModel("/p/a", "kie")).toBe("second/model");
    expect(pickedModel("/p/a", "fal")).toBeNull();
  });
  it("ignores a damaged entry", () => {
    localStorage.setItem("pf-video-pick:/p/a", "{not json");
    expect(readPick("/p/a")).toBeNull();
  });
});
