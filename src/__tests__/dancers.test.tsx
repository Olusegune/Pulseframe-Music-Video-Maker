import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { DancingFamily } from "../DancingFamily";

const css = readFileSync("src/dancers.css", "utf8").split("\r\n").join("\n");

describe("the two dancers on the Home card", () => {
  it("is one picture with a plain description for a screen reader, and nothing inside it is read out", () => {
    const html = renderToStaticMarkup(<DancingFamily />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Two people dancing to the music"');
    expect(html).toContain('<svg viewBox="0 0 170 100"');
    expect(html).toContain('aria-hidden="true"');
    expect((html.match(/class="d-body d-[ab]"/g) ?? []).length).toBe(2);
  });

  it("can be sized, keeping its shape", () => {
    expect(renderToStaticMarkup(<DancingFamily size={50} />)).toContain("width:85px;height:50px");
  });

  it("moves only for people who have not asked for less motion", () => {
    const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}\n/, "");
    expect(outside).not.toMatch(/animation\s*:/);                      // every animation is inside the no-preference block (keyframes do nothing on their own)
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{/);
  });

  it("keeps time: a beat is half a second at 120 BPM, so every cycle is a whole number of beats", () => {
    const durations = [...css.matchAll(/animation:\s*\w+\s+([\d.]+)s/g)].map((m) => Number(m[1]));
    expect(durations.length).toBeGreaterThan(3);
    for (const d of durations) expect((d / 0.5) % 1).toBe(0);
  });
});
