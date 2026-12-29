import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import studioSource from "../Studio.tsx?raw";
import { plain } from "./unwrapped";

const unix = (s: string) => s.split("\r\n").join("\n");
const studio = plain(studioSource);
const wizardCss = unix(readFileSync("src/wizard.css", "utf8"));
const stylesCss = unix(readFileSync("src/styles.css", "utf8"));

/** Layout bugs found by looking at the real screens, kept from coming back. These read the style rules, since no test renders real pixels (scripts/ui-audit.js does that, by hand). */
describe("layout regressions", () => {
  it("the full-screen exit hint sits below the progress bar, not on top of Export and the price", () => {
    const rule = wizardCss.match(/\.focus-exit \{[^}]*\}/)![0];
    const top = Number(rule.match(/top:\s*(\d+)px/)![1]);
    expect(top).toBeGreaterThanOrEqual(56);                                       // the progress bar is about 50 px tall
    expect(rule).toContain("background");                                         // and it is readable over any frame
    expect(wizardCss).toMatch(/\.focus-exit:focus-visible \{ opacity: 1; \}/);    // reachable from the keyboard
  });

  it("on a narrow window the inspector slims down, the title leaves the top bar and the secondary buttons live in the Actions menu", () => {
    const rule = stylesCss.slice(stylesCss.indexOf("@media (max-width: 1320px) {\n  .inspector"));
    expect(rule).toContain(".inspector { width: 340px; }");
    expect(rule).toContain(".topbar > div:first-child { display: none; }");
    expect(studio).toContain(">Actions ▾<");
  });

  it("the timeline never takes more than about 60% of the window, so the player keeps its room, and never so short that shot pictures are slivers", () => {
    expect(studio).toContain("window.innerHeight * (maxed ? 0.8 : 0.6)");   // 60% of the window, 80% only when the person maximized the timeline
    expect(studio).toContain("Math.min(maxed ? cap : height, cap)");
    expect(studio).toContain("CARD_MIN");
  });

  it("the inspector's width comes from the window alone, so it can never take turns with the top bar and flicker", () => {
    expect(studio).toContain("max(300px, calc(31vw - 38px))");
    expect(studio).not.toContain("useBarFold");
  });

  it("the full-screen view hides the test-shot note along with the rest of the chrome", () => {
    expect(wizardCss).toContain(".studio.focus .g-test { display: none; }");
  });
});
