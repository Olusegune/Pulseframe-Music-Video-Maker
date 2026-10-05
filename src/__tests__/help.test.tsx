import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import guide from "../../docs/GETTING_STARTED.md?raw";

vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));

import { HelpSheet, docImage } from "../Help";

const refs = [...guide.matchAll(/^!\[([^\]]*)\]\((img\/[^)]+)\)\s*$/gm)].map((m) => ({ alt: m[1], path: m[2] }));

describe("the documentation's screenshots", () => {
  it("has some, each with a caption, and every one exists in docs/img", () => {
    expect(refs.length).toBeGreaterThanOrEqual(6);
    for (const r of refs) {
      expect(r.alt.length, `${r.path} needs a caption`).toBeGreaterThan(10);
      expect(docImage(r.path), `${r.path} is in the guide but not in docs/img: run node scripts/docshots.mjs`).toBeTruthy();
    }
  });

  it("are drawn in the in-app guide as pictures with captions", () => {
    const html = renderToStaticMarkup(<HelpSheet onClose={() => {}} />);
    expect((html.match(/<figure class="guide-shot">/g) ?? []).length).toBe(refs.length);
    expect(html).toContain("<figcaption>");
    expect(html).not.toContain("![");                    // none left as plain text
  });

  it("the guide has a section on the sound of each shot, and the shortcuts include it", () => {
    expect(guide).toContain("## 24. The sound of each shot");
    expect(guide).toContain("`Shift+M`");
  });
});
