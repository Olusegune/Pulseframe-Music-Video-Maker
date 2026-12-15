import { describe, expect, it } from "vitest";
import { collectNotices, noticeSummary, type NoticeInput } from "../notices";

const none: NoticeInput = { failed: [], attention: [], keyframeFail: [], flagged: [], pendingKeyframes: 0, look: null };

describe("the notification centre list", () => {
  it("is empty when all is well", () => {
    expect(collectNotices(none)).toEqual([]);
    expect(noticeSummary([])).toEqual({ count: 0, level: null });
  });
  it("puts failures first, then what needs a look, then what only waits for a yes", () => {
    const list = collectNotices({ failed: [{ shot: "S01-01", error: "The provider was busy." }], attention: ["S02-01", "S02-02"], keyframeFail: ["S03-01"], flagged: ["S04-01"], pendingKeyframes: 5, look: { title: "The whole film leans yellow.", more: 2 } });
    expect(list.map((n) => n.id)).toEqual(["failed", "attention", "kfail", "flagged", "look", "approve"]);
    expect(list.map((n) => n.level)).toEqual(["error", "warn", "warn", "warn", "warn", "info"]);
    expect(noticeSummary(list)).toEqual({ count: 6, level: "error" });
  });
  it("says what and where, with singular and plural wording, and the first reason a render failed", () => {
    const [failed, att, approve] = collectNotices({ ...none, failed: [{ shot: "S01-01", error: "  The provider\n was busy. " }], attention: ["S02-01"], pendingKeyframes: 1 });
    expect(failed).toMatchObject({ title: "1 render failed", go: "queue", detail: "S01-01: The provider was busy." });
    expect(att).toMatchObject({ title: "1 shot needs a look", go: "review" });
    expect(approve).toMatchObject({ title: "1 keyframe waiting for your approval", go: "approve" });
  });
  it("names at most four shots and counts the rest, and sends a shot's notice to that shot", () => {
    const ids = ["A", "B", "C", "D", "E", "F"];
    const [k] = collectNotices({ ...none, keyframeFail: ids });
    expect(k.detail).toContain("A, B, C, D and 2 more");
    expect(k.go).toBe("shot:A");
  });
  it("is info only when nothing is wrong, only waiting", () => {
    expect(noticeSummary(collectNotices({ ...none, pendingKeyframes: 3 }))).toEqual({ count: 1, level: "info" });
  });
});
