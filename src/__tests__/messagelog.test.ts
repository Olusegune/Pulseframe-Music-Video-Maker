import { describe, expect, it } from "vitest";
import { LOG_MAX, addMessage, ago } from "../messageLog";

const m = (text: string, title = "Direction stopped") => ({ title, text, level: "error" as const });

describe("the Earlier list", () => {
  it("keeps the newest first and tidies the text", () => {
    let l = addMessage([], m("First\n  one"), 1000);
    l = addMessage(l, m("Second"), 2000);
    expect(l.map((x) => x.text)).toEqual(["Second", "First one"]);
    expect(l[0].id).toBeGreaterThan(l[1].id);
  });
  it("does not add the same message twice in a row, and ignores empty text", () => {
    const a = addMessage([], m("Busy."));
    expect(addMessage(a, m("Busy."))).toBe(a);
    expect(addMessage(a, m("   "))).toBe(a);
    expect(addMessage(a, m("Busy.", "Can't play"))).toHaveLength(2);       // another title is another message
  });
  it("keeps at most twenty and cuts very long text", () => {
    let l: ReturnType<typeof addMessage> = [];
    for (let i = 0; i < LOG_MAX + 5; i++) l = addMessage(l, m(`error ${i}`));
    expect(l).toHaveLength(LOG_MAX);
    expect(l[0].text).toBe(`error ${LOG_MAX + 4}`);
    expect(addMessage([], m("x".repeat(900)))[0].text).toHaveLength(400);
  });
  it("says how long ago", () => {
    expect(ago(0, 10_000)).toBe("just now");
    expect(ago(0, 5 * 60_000)).toBe("5 min ago");
    expect(ago(0, 3 * 3600_000)).toBe("3 h ago");
  });
});
