/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import styles from "../../analysis/pulseframe_analysis/styles.json";

const files = Object.keys(import.meta.glob("../../public/styles/*.webp", { query: "?url" }));

describe("style preview pictures", () => {
  it("has one for every style, and none left over", () => {
    const pictures = files.map((f) => f.slice(f.lastIndexOf("/") + 1, -".webp".length)).sort();
    expect(pictures).toEqual(styles.styles.map((s) => s.id).sort());
  });
});
