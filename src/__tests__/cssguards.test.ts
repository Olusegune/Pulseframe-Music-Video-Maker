import { describe, expect, it } from "vitest";
// @ts-ignore: the front end has no Node types; vitest runs in Node, and its ?raw import of CSS comes back empty
import { readFileSync } from "node:fs";

const css: string = readFileSync(new URL("../styles.css", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"), "utf8").replace(/\r\n/g, "\n");

const rule = (sel: string) => css.split("\n").find((l) => l.startsWith(sel));

describe("styles that once hid or misplaced something", () => {
  it("the banner's description rule does not reach into the button (it turned 'Create the production' pale on orange)", () => {
    expect(css).not.toMatch(/\.pr-callout\s+span/);                         // a descendant rule matches the button's own spans
    expect(rule(".pr-callout > div > span")).toBeTruthy();
    expect(rule(".cta.warm")).toMatch(/color:\s*#1a0f02/);                    // the button's own dark text
  });
  it("the hint lines under the directions sit in the same centred column as the introduction", () => {
    expect(rule(".dir-intro")).toMatch(/max-width:\s*640px/);
    expect(rule(".dir-hints")).toMatch(/max-width:\s*640px/);
    expect(rule(".dir-hints")).toMatch(/margin:\s*0 auto/);
  });
});
