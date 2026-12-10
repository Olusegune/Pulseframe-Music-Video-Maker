import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { KEY_GROUPS, KEY_GUIDE, SETTINGS_TABS, Settings, keyNeeds } from "../Settings";
import type { KeyStatus } from "../api";

const none: KeyStatus = { openai: false, fal: false, kie: false, google: false, elevenlabs: false, openrouter: false };

describe("Settings", () => {
  it("has the four tabs, Accounts first", () => {
    expect(SETTINGS_TABS.map((t) => t.label)).toEqual(["Accounts", "AI brain", "This computer", "Updates"]);
  });

  it("is called Settings, opens on Accounts and tells a beginner how many keys to get", () => {
    const html = renderToStaticMarkup(<Settings onClose={() => {}} />);
    expect(html).toContain("<h2>Settings</h2>");
    expect(html).not.toContain("Connections");
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("How many keys do you need?");
    expect(html).toContain("Most people need two keys");
    expect(html).toContain("Pictures and video: no key yet");
    expect(html).toContain("Planning your film: no key yet");
    // the other tabs' panels are not in the page until chosen
    expect(html).not.toContain("Interface size");
  });

  it("puts every key in exactly one group, with the first-choice renderer first", () => {
    const ids = KEY_GROUPS.flatMap((g) => g.ids).sort();
    expect(ids).toEqual(["anthropic", "elevenlabs", "fal", "google", "kie", "openai", "openrouter", "topaz"]);
    expect(KEY_GROUPS[0].ids[0]).toBe("kie");
    expect(KEY_GROUPS[2].ids).toEqual(["elevenlabs", "topaz"]);
  });

  it("says what is covered by the keys that are connected, and Google covers both", () => {
    expect(keyNeeds(none)).toEqual({ render: [], plan: [] });
    expect(keyNeeds({ ...none, kie: true, openrouter: true })).toEqual({ render: ["Kie.ai"], plan: ["OpenRouter"] });
    expect(keyNeeds({ ...none, kie: true, anthropic: true })).toEqual({ render: ["Kie.ai"], plan: ["Claude"] });
    expect(keyNeeds({ ...none, google: true })).toEqual({ render: ["Google Gemini"], plan: ["Google Gemini"] });
    expect(keyNeeds({ ...none, elevenlabs: true })).toEqual({ render: [], plan: [] });
  });

  it("the guide says that nothing is needed with a free setup, and that nothing is charged unseen", () => {
    expect(KEY_GUIDE).toMatch(/need none/);
    expect(KEY_GUIDE).toMatch(/Nothing is charged without showing you the price/);
  });
});
