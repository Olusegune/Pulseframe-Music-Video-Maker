import { describe, expect, it } from "vitest";

// A word the app compares with (a state, a unit, a key) must never be translated: in Korean or Chinese the comparison would silently fail.
// The labels below are set and compared with the same call, so both sides change language together.
const SAME_ON_BOTH_SIDES = ["Cleaning…", "Enlarging…", "Looking…", "Testing…"];

describe("translated words are only shown, never compared", () => {
  it("no comparison or computed key uses one", () => {
    const bad: string[] = [];
    const files = import.meta.glob("../*.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    expect(Object.keys(files).length).toBeGreaterThan(100);
    for (const [f, text] of Object.entries(files)) {
      for (const m of text.matchAll(/(?:[!=]==?\s*(?:t|tr|tx)\("([^"]*)"\)|\[(?:t|tr|tx)\("([^"]*)"\)\]:)/g)) {
        const word = m[1] ?? m[2];
        if (!SAME_ON_BOTH_SIDES.includes(word)) bad.push(`${f}: ${word}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
