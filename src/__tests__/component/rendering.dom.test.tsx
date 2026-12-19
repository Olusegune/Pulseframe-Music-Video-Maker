// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }) }));
const asked = vi.hoisted(() => ({ yes: false, n: 0 }));
vi.mock("../../ask", () => ({ ask: vi.fn(async () => { asked.n += 1; return asked.yes; }) }));

import { RenderingSheet, bandWord, nextCard, scaledValue } from "../../RenderingShading";

const REG = {"note": "Creative weights that describe a desired appearance. No renderer is involved, and results vary by model.", "bands": {"0": "omit", "1-25": "subtle", "26-55": "moderate", "56-80": "pronounced", "81-100": "strong"}, "controls": {"globalIllumination": {"phrase": "indirect light bouncing between surfaces", "plain": "How much light bounces between surfaces and fills shadows with the colour of what is nearby.", "label": "Bounced light"}, "subsurfaceScattering": {"phrase": "light diffusing through thin translucent surfaces", "plain": "How much light seems to glow through thin skin, ears, fingers or leaves.", "label": "Glowing translucency"}, "ambientOcclusion": {"phrase": "soft contact shadows in creases", "plain": "How dark the small contact shadows are in creases and where objects meet.", "label": "Contact shadows"}, "caustics": {"phrase": "focused light patterns through glass or water", "plain": "Bright patterns of light focused through glass, water or gems.", "label": "Light through glass and water"}, "specular": {"phrase": "reflective highlights", "plain": "How strong and sharp the shiny highlights are.", "label": "Shiny highlights"}, "detail": {"phrase": "fine surface texture", "plain": "How much fine texture the surfaces show: pores, weave, grain.", "label": "Surface detail"}, "volumetrics": {"phrase": "light scattering in the air", "plain": "Beams and haze: light that can be seen in the air.", "label": "Light in the air"}, "bloom": {"phrase": "soft glow around bright highlights", "plain": "A soft glow that spreads from the brightest highlights.", "label": "Glow"}}, "advanced": {"roughness": {"label": "Surface roughness", "phrase": "natural variation in surface roughness", "plain": "How uneven and worn surfaces look, from glassy-smooth to rough."}, "sheen": {"label": "Fabric sheen", "phrase": "soft fabric sheen at grazing angles", "plain": "The soft shine on cloth where it catches light at an angle."}, "refraction": {"label": "Bending light", "phrase": "light bending through transparent materials", "plain": "How clearly glass and water bend what is behind them."}, "hair": {"label": "Hair strands", "phrase": "fine individual hair strands catching the light", "plain": "Visible strands and flyaway fibres in hair."}, "skinTexture": {"label": "Skin texture", "phrase": "natural skin texture with fine pores", "plain": "Visible pores and fine skin texture."}, "atmosphericDepth": {"label": "Distance haze", "phrase": "atmospheric depth with softly hazed distance", "plain": "How much the far background fades into haze."}}, "presets": [{"id": "feature", "name": "Feature Animation", "inspiration": "RenderMan", "description": "Rounded forms, velvet-soft occlusion, peach indirect bounce, warm translucent edges on skin and lavender shadows.", "card": "/rendering/cards/feature.webp", "basePrompt": "Soft sculpted feature-animation shading and rounded tonal transitions", "controls": {"globalIllumination": 80, "subsurfaceScattering": 70, "ambientOcclusion": 40, "caustics": 10, "specular": 40, "detail": 30, "volumetrics": 20, "bloom": 10}, "custom": false, "drops_colour": false}, {"id": "daylight", "name": "Architectural Daylight", "inspiration": "V-Ray", "description": "Crisp neutral midday sun through glazing, diagonal window shadows, strong realistic reflected daylight, polished brass, clear amber glass and sharp refractive caustics.", "card": "/rendering/cards/daylight.webp", "basePrompt": "Crisp daylight with neutral whites and clean shadow boundaries", "controls": {"globalIllumination": 80, "subsurfaceScattering": 50, "ambientOcclusion": 50, "caustics": 80, "specular": 50, "detail": 60, "volumetrics": 20, "bloom": 10}, "custom": false, "drops_colour": false}, {"id": "portrait", "name": "Cinematic Portrait", "inspiration": "Arnold", "description": "Intimate low-key portrait, deep charcoal shadows, single warm side softbox, skin microtexture and fine flyaway fibers with subtle subsurface warmth.", "card": "/rendering/cards/portrait.webp", "basePrompt": "Low-key portrait shading with gentle highlight rolloff", "controls": {"globalIllumination": 60, "subsurfaceScattering": 90, "ambientOcclusion": 40, "caustics": 0, "specular": 50, "detail": 80, "volumetrics": 10, "bloom": 0}, "custom": false, "drops_colour": false}, {"id": "spectral", "name": "Spectral Glass", "inspiration": "Octane", "description": "Vivid cyan and violet spectral dispersion, luminous glass and dazzling prismatic caustic light ribbons on adjacent surfaces, deep midnight shadows.", "card": "/rendering/cards/spectral.webp", "basePrompt": "Spectral dispersion and jewel-like color separation", "controls": {"globalIllumination": 60, "subsurfaceScattering": 30, "ambientOcclusion": 30, "caustics": 90, "specular": 80, "detail": 90, "volumetrics": 40, "bloom": 80}, "custom": false, "drops_colour": false}, {"id": "natural", "name": "Natural Bounce", "inspiration": "Cycles", "description": "Earthy olive skylight, soft overcast neutral light, gently bounced diffuse light, matte fabric weave, subdued reflections and natural surface roughness.", "card": "/rendering/cards/natural.webp", "basePrompt": "Natural earthy shading with soft overcast gradients", "controls": {"globalIllumination": 80, "subsurfaceScattering": 60, "ambientOcclusion": 40, "caustics": 0, "specular": 30, "detail": 60, "volumetrics": 10, "bloom": 0}, "custom": false, "drops_colour": false}, {"id": "polish", "name": "Glossy Contrast", "inspiration": "Redshift", "description": "Glossy luxury finish, electric crimson rim light against a dark background, broad polished specular highlights and strong cool fill.", "card": "/rendering/cards/polish.webp", "basePrompt": "High contrast polished surfaces and colored edge lighting", "controls": {"globalIllumination": 60, "subsurfaceScattering": 40, "ambientOcclusion": 30, "caustics": 10, "specular": 80, "detail": 50, "volumetrics": 20, "bloom": 40}, "custom": false, "drops_colour": false}, {"id": "atmosphere", "name": "Volumetric Epic", "inspiration": "Unreal Engine", "description": "Dramatic blue hour, strong slanting golden sun shafts in cool blue volumetric mist, sharp rim silhouette and atmospheric depth.", "card": "/rendering/cards/atmosphere.webp", "basePrompt": "Cinematic separation of warm edges and cool depths", "controls": {"globalIllumination": 60, "subsurfaceScattering": 50, "ambientOcclusion": 30, "caustics": 10, "specular": 40, "detail": 70, "volumetrics": 90, "bloom": 30}, "custom": false, "drops_colour": false}, {"id": "soft", "name": "Soft Interior", "inspiration": "Corona", "description": "High key airy cream daylight, broad milky indirect bounce, pale limestone surroundings, soft penumbra and delicate pastel warmth.", "card": "/rendering/cards/soft.webp", "basePrompt": "Airy high-key shading with pale diffuse gradients", "controls": {"globalIllumination": 90, "subsurfaceScattering": 60, "ambientOcclusion": 30, "caustics": 10, "specular": 20, "detail": 50, "volumetrics": 10, "bloom": 20}, "custom": false, "drops_colour": false}, {"id": "layers", "name": "Atmospheric Detail", "inspiration": "Karma", "description": "Layered smoky turquoise atmosphere, suspended gold dust catching narrow directional light and intricate weathered, finely textured materials.", "card": "/rendering/cards/layers.webp", "basePrompt": "Layered atmospheric perspective and weathered surfaces", "controls": {"globalIllumination": 60, "subsurfaceScattering": 50, "ambientOcclusion": 40, "caustics": 0, "specular": 40, "detail": 90, "volumetrics": 80, "bloom": 40}, "custom": false, "drops_colour": false}, {"id": "studio", "name": "Precision Studio", "inspiration": "KeyShot", "description": "Clean pale silver studio sweep, reflective molded enamel and satin surfaces, precise rectangular softbox reflections, controlled product lighting.", "card": "/rendering/cards/studio.webp", "basePrompt": "Precise studio shading with clean softbox shapes", "controls": {"globalIllumination": 60, "subsurfaceScattering": 20, "ambientOcclusion": 30, "caustics": 0, "specular": 80, "detail": 30, "volumetrics": 0, "bloom": 0}, "custom": false, "drops_colour": false}, {"id": "ink", "name": "Stylized NPR", "inspiration": "", "description": "Bold indigo ink linework, flat cel-shaded planes, graphic two-tone shadows, dry brush hatching and printed gouache texture.", "card": "/rendering/cards/ink.webp", "basePrompt": "Ink contours, cel shading and dry brush hatching", "controls": {"globalIllumination": 20, "subsurfaceScattering": 0, "ambientOcclusion": 20, "caustics": 0, "specular": 10, "detail": 20, "volumetrics": 0, "bloom": 0}, "custom": false, "drops_colour": false}, {"id": "clay", "name": "Clay Render", "inspiration": "", "description": "Unpainted monochrome matte warm grey clay maquette across every object including eyes, hair and background, strong contact occlusion and sculpted tool marks.", "card": "/rendering/cards/clay.webp", "basePrompt": "Unpainted monochrome matte clay sculpture", "controls": {"globalIllumination": 70, "subsurfaceScattering": 0, "ambientOcclusion": 90, "caustics": 0, "specular": 0, "detail": 20, "volumetrics": 0, "bloom": 0}, "custom": false, "drops_colour": true}, {"id": "pbr", "name": "PBR Cinematic", "inspiration": "", "description": "Physically plausible wet materials, tiny rain droplets, detailed surface roughness, subtle Fresnel edge reflections, slate blue overcast storm light.", "card": "/rendering/cards/pbr.webp", "basePrompt": "Plausible material roughness and grazing-angle reflections", "controls": {"globalIllumination": 60, "subsurfaceScattering": 50, "ambientOcclusion": 40, "caustics": 10, "specular": 80, "detail": 90, "volumetrics": 20, "bloom": 10}, "custom": false, "drops_colour": false}, {"id": "miniature", "name": "Miniature Diorama", "inspiration": "", "description": "Handcrafted stop-motion miniature, tangible needle felt fibers, stitched textile seams, tiny model scenery, a shallow macro focal plane and warm practical lights.", "card": "/rendering/cards/miniature.webp", "basePrompt": "Handcrafted miniature texture and macro focus falloff", "controls": {"globalIllumination": 70, "subsurfaceScattering": 0, "ambientOcclusion": 50, "caustics": 0, "specular": 10, "detail": 70, "volumetrics": 10, "bloom": 10}, "custom": false, "drops_colour": false}]};
let state: Record<string, unknown> = { schema: 1, mode: "off" };
const got = () => ({ state, resolved: null, warnings: [], locked: false, can_undo: false, can_redo: false });
const calls = (action: string) => fake.called("rendering").filter((c) => c.args?.action === action);

beforeEach(() => {
  fake.reset(); asked.yes = false; asked.n = 0; state = { schema: 1, mode: "off" };
  fake.on("rendering", (a) => {
    if (a?.action === "registry") return REG;
    if (a?.action === "preview") return { active: false, before: "", after: "", added: "", avoid: "", skipped: [], left_out: [], preset: null };
    if (a?.action === "set") { state = { ...state, ...(a.data as object), schema: 1 }; if ((a.data as { preset?: string })?.preset) state.mode = "on"; }
    return got();
  });
  fake.on("rerender", () => ({ model: "Nano Banana 2", provider: "kie", variants: 1, usd_est: 0.04, words: "Matte sculpted surfaces.", avoid: "", skipped: [], conflicts: [], limits: ["Keeping the people the same is attempted, not guaranteed."] }));
});
afterEach(cleanup);

describe("Rendering & Shading sheet", () => {
  it("shows all 14 looks with their names under the picture, starts Off, and says results vary by model", async () => {
    render(<RenderingSheet dir="C:\\p\\Song" shots={[{ id: "S01-01" }]} onClose={() => {}} />);
    expect(await screen.findByRole("radio", { name: /Feature Animation/ })).toBeInTheDocument();
    for (const n of ["Architectural Daylight", "Cinematic Portrait", "Spectral Glass", "Natural Bounce", "Glossy Contrast", "Volumetric Epic", "Soft Interior", "Atmospheric Detail", "Precision Studio", "Stylized NPR", "Clay Render", "PBR Cinematic", "Miniature Diorama"]) {
      expect(screen.getByRole("radio", { name: new RegExp(n) })).toBeInTheDocument();
    }
    expect(screen.getAllByRole("radio").filter((r) => r.className.includes("rs-card"))).toHaveLength(14);
    expect(screen.getByText(/results vary by model/i)).toBeInTheDocument();
    expect(screen.getByText(/Off: pictures are asked for exactly as before/)).toBeInTheDocument();
    expect(calls("set")).toHaveLength(0);                       // opening the sheet changes nothing
  });

  it("looking at a card or its larger preview makes no change and no request; choosing one turns it on", async () => {
    const user = userEvent.setup();
    render(<RenderingSheet dir="C:\\p\\Song" onClose={() => {}} />);
    await user.click(await screen.findByRole("button", { name: /Larger preview of Spectral Glass/ }));
    expect(await screen.findByAltText(/Spectral Glass: an example/)).toBeInTheDocument();
    expect(calls("set")).toHaveLength(0);
    expect(fake.called("rerender")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(screen.getByRole("radio", { name: /Spectral Glass/ }));
    await waitFor(() => expect(calls("set")).toHaveLength(1));
    expect(calls("set")[0].args?.data).toMatchObject({ preset: "spectral", mode: "on" });
    expect(await screen.findByRole("radio", { name: /Spectral Glass/ })).toHaveAttribute("aria-checked", "true");
  });

  it("moves between the cards with the arrow keys (one tab stop)", async () => {
    const user = userEvent.setup();
    render(<RenderingSheet dir="C:\\p\\Song" onClose={() => {}} />);
    const first = await screen.findByRole("radio", { name: /Feature Animation/ });
    expect(first).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: /Spectral Glass/ })).toHaveAttribute("tabindex", "-1");
    first.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: /Architectural Daylight/ })).toHaveFocus();
  });

  it("asks for the price before a re-render and sends nothing when it is declined", async () => {
    const user = userEvent.setup();
    state = { schema: 1, mode: "off" };
    render(<RenderingSheet dir="C:\\p\\Song" shots={[{ id: "S01-01" }]} onClose={() => {}} />);
    await screen.findByRole("radio", { name: /Feature Animation/ });
    await user.click(screen.getByText("Re-render a keyframe in another look"));
    await user.selectOptions(screen.getByLabelText("Shot to re-render"), "S01-01");
    await user.selectOptions(screen.getByLabelText("Look to apply"), "clay");
    await user.click(screen.getByRole("button", { name: "Show price" }));
    expect(await screen.findByText(/About \$0\.040/)).toBeInTheDocument();
    expect(screen.getAllByText(/attempted, not guaranteed/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: /Make it for about/ }));
    expect(asked.n).toBe(1);
    expect(fake.called("rerender").filter((c) => c.args?.action === "queue")).toHaveLength(0);
  });
});

describe("pure helpers", () => {
  it("scales once and bands like the engine", () => {
    expect(scaledValue(80, 50)).toBe(40);
    expect(scaledValue(5, 50)).toBe(3);
    expect(bandWord(0, REG.bands)).toBe("omit");
    expect(bandWord(10, REG.bands)).toBe("subtle");
    expect(bandWord(40, REG.bands)).toBe("moderate");
    expect(bandWord(70, REG.bands)).toBe("pronounced");
    expect(bandWord(100, REG.bands)).toBe("strong");
  });
  it("moves a card index with the arrow keys and wraps", () => {
    expect(nextCard(13, "ArrowRight", 14)).toBe(0);
    expect(nextCard(0, "ArrowLeft", 14)).toBe(13);
    expect(nextCard(2, "ArrowDown", 14)).toBe(6);
    expect(nextCard(2, "End", 14)).toBe(13);
  });
});
