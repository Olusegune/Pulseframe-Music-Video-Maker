import { afterEach, describe, expect, it, vi } from "vitest";
import { LANGUAGES, language, t } from "../i18n";
import { TABLES } from "../locales";

const screens = import.meta.glob("../**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const places = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
const used = Object.entries(screens).filter(([f]) => !f.endsWith("/i18n.ts") && !f.includes("__tests__"))
  .flatMap(([, text]) => [...text.matchAll(/\b(?:t|tr|tx)\(("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1]) as string));

afterEach(() => vi.unstubAllGlobals());
const chosen = (v: string) => vi.stubGlobal("localStorage", { getItem: () => v, setItem: () => {} });

describe("the screens in other languages", () => {
  it("has every language for every piece of text the screens ask for", () => {
    expect(used.length).toBeGreaterThan(1000);
    for (const [lang, table] of Object.entries(TABLES)) expect([...new Set(used)].filter((s) => !(s in table)), lang).toEqual([]);
  });
  it("fills only places the English has, and leaves out only English plural endings", () => {
    // "scene{n}" takes an English "s": a translation must not show it
    const endings = (en: string) => new Set([...en.matchAll(/(?<=[A-Za-z]{2})\{\w+\}/g)].map((m) => m[0]));
    const bad: string[] = [];
    // here the place held an English "is", "has" or "s have", which these languages do not say
    const verbs = ["{n} shot{n2} no take yet", "All {n} {n2} voiced", "of them still {n} issues", "still being checked.", "Add {kind}{n}"];
    for (const table of Object.values(TABLES)) for (const [en, one] of Object.entries(table)) {
      if (verbs.some((v) => en.includes(v))) continue;
      const asked = places(en).split(",").filter(Boolean), got = places(one).split(",").filter(Boolean);
      if (got.some((p) => !asked.includes(p)) || asked.some((p) => !got.includes(p) && !endings(en).has(p))) bad.push(`${en} => ${one}`);
    }
    expect(bad).toEqual([]);
  });
  it("speaks the chosen language, and English for anything not translated or not chosen", () => {
    chosen("ko");
    expect(t("Language")).toBe("언어");
    chosen("zh-CN");
    expect(t("Language")).toBe("语言");
    expect(t("Not translated yet")).toBe("Not translated yet");
    chosen("xx");
    expect(language()).toBe("en");
    expect(LANGUAGES.map((l) => l.id)).toEqual(["en", "ko", "zh-CN", "es", "ja"]);
    expect(Object.keys(TABLES).sort()).toEqual(LANGUAGES.map((l) => l.id).filter((i) => i !== "en").sort());
  });
});
