import { describe, expect, it } from "vitest";
import { primaryAction } from "../primaryAction";

const base = { hasPlan: true, directed: true, described: 10, next: "keyframes", canRender: true, toRender: 10, shots: 10 };

describe("the one primary action of the Studio's top bar", () => {
  it("is nothing before there is a plan to work on", () => {
    expect(primaryAction({ ...base, hasPlan: false })).toBeNull();
  });
  it("is Direct My Video while the shots are only the song's own cut, with nothing described in them", () => {
    expect(primaryAction({ ...base, directed: false, described: 0 })!.id).toBe("direct");
    expect(primaryAction({ ...base, directed: false, described: 10 })!.id).toBe("keyframes");      // a plan from a script or a Producer package goes on to keyframes
    expect(primaryAction({ ...base, next: "plan" })!.id).toBe("direct");
    expect(primaryAction({ ...base, next: "song" })!.label).toBe("Direct My Video");
  });
  it("follows the Golden Path: keyframes, then video, then export", () => {
    expect(primaryAction({ ...base, next: "keyframes" })).toMatchObject({ id: "keyframes", label: "Generate all keyframes" });
    expect(primaryAction({ ...base, next: "video" })).toMatchObject({ id: "render", label: "Render all shots" });
    expect(primaryAction({ ...base, next: "export" })).toMatchObject({ id: "export", label: "Export video" });
  });
  it("asks for a look at the keyframes already made before it offers to pay for more", () => {
    expect(primaryAction({ ...base, pending: 2 })).toMatchObject({ id: "approve", label: "Approve 2 keyframes" });
    expect(primaryAction({ ...base, pending: 1 })!.label).toBe("Approve 1 keyframe");
    expect(primaryAction({ ...base, next: "video", pending: 2 })!.id).toBe("render");
  });
  it("counts the shots left to render", () => {
    expect(primaryAction({ ...base, next: "video", toRender: 4 })!.label).toBe("Render 4 shots");
    expect(primaryAction({ ...base, next: "video", toRender: 1, shots: 10 })!.label).toBe("Render 1 shot");
  });
  it("asks for a renderer instead of offering a render that cannot start", () => {
    expect(primaryAction({ ...base, next: "video", canRender: false })).toMatchObject({ id: "setup", label: "Connect a renderer" });
  });
  it("offers Export when every shot is rendering or has video", () => {
    expect(primaryAction({ ...base, next: "video", toRender: 0 })!.id).toBe("export");
  });
  it("always has a title that says what pressing it does", () => {
    for (const next of ["song", "plan", "keyframes", "video", "export", null]) expect(primaryAction({ ...base, next })!.title.length).toBeGreaterThan(15);
  });
});
