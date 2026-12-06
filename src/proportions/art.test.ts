import { describe, expect, it } from "vitest";
import { controlSpecs } from "./proportions";
import { ART_FILES, artFor, artUrl, iconFor } from "./art";

describe("the supplied proportion art", () => {
  it("is in the app: every picture the screen can name exists at both sizes", () => {
    const have = Object.keys(import.meta.glob("/public/art/prop/*/*.png")).map((k) => k.replace("/public", ""));
    for (const f of ART_FILES) for (const s of [128, 512] as const) expect(have, `${f} ${s}`).toContain(artUrl(f, s));
  });

  it("has a picture for every control, and every one it names is a real file", () => {
    for (const c of controlSpecs) expect(ART_FILES, c.id).toContain(artFor(c.id).file);
    expect(artFor(null).file).toBe("proportions");
    expect(artFor("preset").file).toBe("proportion-presets");
    for (const c of controlSpecs) { const i = iconFor(c.id); if (i) expect(ART_FILES).toContain(i); }
  });

  it("follows the control: legs show legs, eyes show eyes", () => {
    expect(artFor("legLength").file).toBe("elongated-legs");
    expect(artFor("eyeSpacing").file).toBe("eye-scale");
    expect(artFor("shapeLanguage").file).toBe("shape-language");
  });
});
