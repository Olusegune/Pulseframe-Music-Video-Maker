// Browser-only UI preview (`?mock`): answers the app's backend calls with local sample data so the
// screens can be checked outside the desktop shell. Never active inside the Tauri app.
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";

export async function installMock() {
  // The sample project (sample-data/, committed) lives outside public/ so it never ships in the app bundle.
  const url = (f: string) => new URL(`../sample-data/${f}`, import.meta.url).href;
  const [song_map, production, preview, concepts] = await Promise.all(["songmap.json", "production.json", "preview.json", "concepts.json"].map((n) => fetch(url(n)).then((r) => r.json())));
  const noScript = new URLSearchParams(location.search).get("mock") === "noscript";
  const now = Date.now() / 1000;
  const jobs = [
    { id: "j1", shot_id: "S01-01", plan: "production", provider: "fal", model: preview.manifest.model, state: "submitted", overrides: {}, provider_job_id: "r1", output: null, error: null, cost: null, created: now - 130, updated: now - 5, submitted: now - 95, detail: "in progress", progress: 0.55, attempts: 1, shot_start: 0, shot_end: 2 },
    { id: "j5", shot_id: "S01-05", plan: "production", provider: "fal", model: preview.manifest.model, state: "submitted", overrides: {}, provider_job_id: "r5", output: null, error: null, cost: null, created: now - 125, updated: now - 5, submitted: now - 20, attempts: 1, shot_start: 8.5, shot_end: 11 },
    { id: "j6", shot_id: "S01-06", plan: "production", provider: "fal", model: preview.manifest.model, state: "queued", overrides: {}, provider_job_id: null, output: null, error: null, cost: null, created: now - 120, updated: now - 120, estimate_usd: 1.2, attempts: 0, shot_start: 11, shot_end: 13 },
    { id: "j2", shot_id: "S01-02", plan: "production", provider: "fal", model: preview.manifest.model, state: "failed", overrides: {}, provider_job_id: "r2", output: null, error: "422: Prompt was flagged by the provider's content filter.", cost: null, created: now, updated: now, attempts: 1, shot_start: 2, shot_end: 4.5 },
    { id: "j4", shot_id: "S01-04", plan: "production", provider: "fal", model: preview.manifest.model, state: "ready", overrides: {}, provider_job_id: "r4", output: "x.mp4", error: null, cost: null, created: now - 260, updated: now - 140, submitted: now - 200, attempts: 1, shot_start: 6.5, shot_end: 8.5,
      review: { reviewed: true, status: "needs_attention", summary: "Sege is missing his beard and the suitcase is in the wrong place.", visual: { model: "gpt-5" },
        issues: [{ kind: "character", severity: "major", detail: "Sege has no beard; the sheet shows a trimmed beard.", fix: "Sege has a neatly trimmed beard." },
                 { kind: "artifact", severity: "minor", detail: "Left hand has six fingers briefly.", fix: "Hands have five fingers." }],
        fixes: ["Sege has a neatly trimmed beard.", "Hands have five fingers."] } },
    { id: "k1", shot_id: "S01-04", plan: "production", provider: "kie", model: "kie/image", state: "ready", kind: "image", overrides: {}, provider_job_id: "k1", output: "../rendering/cards/feature.webp", error: null, cost: null, created: now - 600, updated: now - 590, attempts: 1, shot_start: 6.5, shot_end: 8.5 },
    { id: "k2", shot_id: "S01-04", plan: "production", provider: "kie", model: "kie/image", state: "ready", kind: "image", overrides: {}, provider_job_id: "k2", output: "../rendering/cards/spectral.webp", error: null, cost: null, created: now - 500, updated: now - 490, attempts: 1, shot_start: 6.5, shot_end: 8.5 },
    { id: "j8", shot_id: "S01-04", plan: "production", provider: "fal", model: preview.manifest.model, state: "ready", overrides: {}, provider_job_id: "r8", output: "y.mp4", error: null, cost: null, created: now - 30, updated: now - 10, submitted: now - 90, attempts: 1, shot_start: 6.5, shot_end: 8.5, fix_notes: ["Sege has a neatly trimmed beard."],
      review: { reviewed: true, status: "good", summary: "Sege now has his trimmed beard and the suitcase is where the script puts it.", visual: { model: "gpt-5" }, issues: [], fixes: [] } },
    { id: "j9", shot_id: "S01-07", plan: "production", provider: "fal", model: preview.manifest.model, state: "ready", overrides: {}, provider_job_id: "r9", output: "x.mp4", error: null, cost: null, created: now - 300, updated: now - 240, submitted: now - 290, attempts: 1, shot_start: 14, shot_end: 16,
      review: { reviewed: true, status: "needs_attention", summary: "The room is too bright for the late-night mood.", visual: { model: "gpt-5" }, issues: [{ kind: "look", severity: "major", detail: "Lighting is daylight; the shot should be lit by one lamp.", fix: "One warm lamp, dark room." }], fixes: ["One warm lamp, dark room."] } },
    { id: "j10", shot_id: "S01-07", plan: "production", provider: "fal", model: preview.manifest.model, state: "ready", overrides: {}, provider_job_id: "r10", output: "y.mp4", error: null, cost: null, created: now - 20, updated: now - 8, submitted: now - 80, attempts: 1, shot_start: 14, shot_end: 16, fix_notes: ["One warm lamp, dark room."],
      review: { reviewed: true, status: "minor", summary: "Better, but the lamp flickers oddly at the end.", visual: { model: "gpt-5" }, issues: [{ kind: "artifact", severity: "minor", detail: "The lamp flickers unnaturally in the last second.", fix: "Steady lamp light." }], fixes: [] } },
    { id: "j3", shot_id: "S01-03", plan: "production", provider: "kie", model: "bytedance/seedance-2", state: "uncertain", overrides: {}, provider_job_id: null, output: null, error: "The app closed while this shot was being sent. It may already be rendering (and billed). Check your provider dashboard before retrying.", cost: null, created: now, updated: now, attempts: 1, shot_start: 4.5, shot_end: 6.5 },
  ];
  const project = { title: "Exit Plan", state: "analyzed", song: "song.wav", aspect_ratio: "2.39:1", artist: "Uncle Sege", look: { style: "feature-3d", notes: "Match the character sheet exactly." }, lyrics: "lyrics.txt", script: "script.pdf",
    references: { cast: { Sege: "assets/refs/character_sege.png", Amara: "assets/refs/character_amara.png" } } };
  const shots = (production.scenes as { number: number; shots: { id: string; start: number; end: number; framing?: string; description?: string; performers?: string[] }[] }[])
    .flatMap((sc) => sc.shots.map((sh) => ({ id: sh.id, scene: sc.number, start: sh.start, end: sh.end, framing: sh.framing, beat: sh.description ?? "", performers: sh.performers ?? [],
      status: "planned", locked: false, approved: null, thumb_src: null, thumb_source: "placeholder", preview: null, keyframe: null, versions: [], references: [] })));
  const clips = ["mock/c1.mp4", "mock/c2.mp4", "mock/c3.mp4"];
  const withClips = shots.map((sh, i) => i < 9 ? { ...sh, status: "ready", preview: clips[i % 3], preview_kind: "video", versions: [{ id: "t" + i, n: 1, state: "ready", provider: "fal", model: "m", output: clips[i % 3], kind: "video", created: now, approved: true, media_kind: "video" }] } : sh);
  const withKf = withClips.map((sh) => sh.id === "S01-04" ? { ...sh, keyframe: "assets/kf.png", status: "ready", approved: "j4",
    versions: [{ id: "j4", n: 1, state: "ready", provider: "fal", model: preview.manifest.model, output: "x.mp4", kind: "video", created: now, approved: true, media_kind: "video" }] } : sh);
  const TRANS: Record<string, [string, number | null]> = { "01-02": ["dissolve", null], "01-04": ["wipe_right", 0.8], "02-01": ["whip_left", null] };   // a few cuts that are not plain cuts, so the timeline shows handles in use
  const board = { plan: "production", shots: withKf.map((s) => { const t = Object.entries(TRANS).find(([k]) => s.id.endsWith(k)); return t ? { ...s, transition: t[1][0], transition_s: t[1][1] } : s; }), library: { items: [], assign: { project: [], scenes: {}, shots: {} } } };
  // Sound layers (Takes panel): kept in memory so ticking, volume, delete, restore and split can be tried in the preview
  const sound: Record<string, { split: boolean; layers: Record<string, { on: boolean; gain: number | null; removed: boolean }> }> = {};
  const soundOf = (shot: string) => {
    const e = (sound[shot] ??= { split: false, layers: { song: { on: true, gain: null, removed: false }, all: { on: false, gain: 1, removed: false } } });
    const ids = e.split ? ["song", "voice", "other"] : ["song", "all"];
    const label: Record<string, string> = { song: "Song", all: "Sound from the video model", voice: "Voices", other: "Sound effects and music" };
    const anyTake = ids.some((i) => i !== "song" && e.layers[i].on && !e.layers[i].removed);
    return { shot, native: false, take: { id: "j4", model: "seedance-2", output: "x.mp4" }, has_audio: true, silent: false, split: e.split, changed: Object.keys(soundTouched).includes(shot),
      layers: ids.map((i) => ({ id: i, label: label[i], on: e.layers[i].on && !e.layers[i].removed, gain: e.layers[i].gain, removed: e.layers[i].removed,
        ...(i === "song" ? { effective_gain: e.layers[i].gain ?? (anyTake ? 0.4 : 1), auto: e.layers[i].gain === null } : {}) })) };
  };
  const soundTouched: Record<string, true> = {};
let mockWatched = false;
let mockStyle: string | null = null;
const mockShotLooks: Record<string, string> = {};
let mockFeel: { personality: string; cadence: 1 | 2 | 3; squash: number; anticipation: number; overshoot: number; smear: number; comic_pause: number; face: number } | null = null;
const mockCycles: Record<string, string> = {};
  const soundCall = (a: { action?: string; data?: Record<string, unknown> }) => {
    const d = (a.data ?? {}) as { shot?: string; layer?: string; on?: boolean; gain?: number | null };
    if (a.action === "overview") return soundTouched;
    if (a.action === "levels") {
      const v = soundOf((a.data as { shot?: string } | undefined)?.shot ?? "S01-04");
      const takeOn = v.layers.some((l) => l.id !== "song" && l.on);
      const layers: Record<string, number | null> = {};
      for (const l of v.layers) layers[l.id] = l.on ? (l.id === "song" ? (takeOn ? -21.5 : -13.5) : -21.9 + 20 * Math.log10(l.gain ?? 1)) : null;
      return { shot: v.shot, layers, mix_db: takeOn ? -18.4 : -13.5, peak_db: takeOn ? -7.9 : -10.4, seconds: 2.5 };
    }
    const shot = d.shot ?? "S01-04";
    soundOf(shot);
    const e = sound[shot];
    if (a.action === "reset") { delete sound[shot]; delete soundTouched[shot]; return soundOf(shot); }
    if (a.action === "split") { e.split = true; e.layers.voice = { on: true, gain: 1, removed: false }; e.layers.other = { on: true, gain: 1, removed: false }; soundTouched[shot] = true; }
    if (d.layer && e.layers[d.layer]) {
      const L = e.layers[d.layer];
      if (a.action === "set") { if (d.on !== undefined) { L.on = d.on; if (d.on) L.removed = false; } if ("gain" in d) L.gain = d.gain ?? null; }
      if (a.action === "delete") { L.on = false; L.removed = true; }
      if (a.action === "restore") { L.on = true; L.removed = false; }
      soundTouched[shot] = true;
    }
    return soundOf(shot);
  };
  mockWindows("main");
  let overlays: Record<string, unknown>[] = [
        { id: "o1", kind: "text", text: "EXIT PLAN", x: 0.5, y: 0.5, width: 0.5, start: 0, end: 6, anim: "zoom_in", color: "#ffffff", enabled: true, placed: true, keys: [{ t: 1 }, { t: 4 }] },
        { id: "o2", kind: "shape", shape: "line", x: 0.5, y: 0.6, width: 0.4, height: 0.006, color: "#ffd166", start: 1, end: 6, anim: "wipe", enabled: true, placed: true },
        { id: "o3", kind: "icon", icon: "star", x: 0.8, y: 0.2, width: 0.1, color: "#ffd166", start: 8, end: 12, anim: "pop", name: "Star burst", enabled: true, placed: true },
        { id: "o4", kind: "text", text: "Come downstairs!", x: 0.5, y: 0.8, width: 0.6, start: 14, end: 19, anim: "typewriter", color: "#ffffff", enabled: false, placed: true }];   // layers live in memory so adding, moving, trimming and hiding can be tried in the preview
  let refs: { id: string; kind: string; name: string; files: string[]; notes: string }[] = [
    { id: "r1", kind: "character", name: "Sege", files: ["assets/refs/sege.png"], notes: "Lean, short locs, white undershirt" },
    { id: "r2", kind: "character", name: "Amara", files: ["assets/refs/amara.png"], notes: "" },
    { id: "r3", kind: "set", name: "Night train platform", files: ["assets/refs/platform.png"], notes: "Sodium light, wet concrete" },
    { id: "r4", kind: "prop", name: "Brown leather suitcase", files: ["assets/refs/suitcase.png"], notes: "" }];
  let gone: (typeof refs)[number] | null = null;
  // Rendering & Shading (preview only): the real preset list, with a state that can be changed in memory
  const rsReg = {"note": "Creative weights that describe a desired appearance. No renderer is involved, and results vary by model.", "bands": {"0": "omit", "1-25": "subtle", "26-55": "moderate", "56-80": "pronounced", "81-100": "strong"}, "controls": {"globalIllumination": {"phrase": "indirect light bouncing between surfaces", "plain": "How much light bounces between surfaces and fills shadows with the colour of what is nearby.", "label": "Bounced light"}, "subsurfaceScattering": {"phrase": "light diffusing through thin translucent surfaces", "plain": "How much light seems to glow through thin skin, ears, fingers or leaves.", "label": "Glowing translucency"}, "ambientOcclusion": {"phrase": "soft contact shadows in creases", "plain": "How dark the small contact shadows are in creases and where objects meet.", "label": "Contact shadows"}, "caustics": {"phrase": "focused light patterns through glass or water", "plain": "Bright patterns of light focused through glass, water or gems.", "label": "Light through glass and water"}, "specular": {"phrase": "reflective highlights", "plain": "How strong and sharp the shiny highlights are.", "label": "Shiny highlights"}, "detail": {"phrase": "fine surface texture", "plain": "How much fine texture the surfaces show: pores, weave, grain.", "label": "Surface detail"}, "volumetrics": {"phrase": "light scattering in the air", "plain": "Beams and haze: light that can be seen in the air.", "label": "Light in the air"}, "bloom": {"phrase": "soft glow around bright highlights", "plain": "A soft glow that spreads from the brightest highlights.", "label": "Glow"}}, "advanced": {"roughness": {"label": "Surface roughness", "phrase": "natural variation in surface roughness", "plain": "How uneven and worn surfaces look, from glassy-smooth to rough."}, "sheen": {"label": "Fabric sheen", "phrase": "soft fabric sheen at grazing angles", "plain": "The soft shine on cloth where it catches light at an angle."}, "refraction": {"label": "Bending light", "phrase": "light bending through transparent materials", "plain": "How clearly glass and water bend what is behind them."}, "hair": {"label": "Hair strands", "phrase": "fine individual hair strands catching the light", "plain": "Visible strands and flyaway fibres in hair."}, "skinTexture": {"label": "Skin texture", "phrase": "natural skin texture with fine pores", "plain": "Visible pores and fine skin texture."}, "atmosphericDepth": {"label": "Distance haze", "phrase": "atmospheric depth with softly hazed distance", "plain": "How much the far background fades into haze."}}, "presets": [{"id": "feature", "name": "Feature Animation", "inspiration": "RenderMan", "description": "Rounded forms, velvet-soft occlusion, peach indirect bounce, warm translucent edges on skin and lavender shadows.", "card": "/rendering/cards/feature.webp", "basePrompt": "Soft sculpted feature-animation shading and rounded tonal transitions", "controls": {"globalIllumination": 80, "subsurfaceScattering": 70, "ambientOcclusion": 40, "caustics": 10, "specular": 40, "detail": 30, "volumetrics": 20, "bloom": 10}, "custom": false, "drops_colour": false}, {"id": "daylight", "name": "Architectural Daylight", "inspiration": "V-Ray", "description": "Crisp neutral midday sun through glazing, diagonal window shadows, strong realistic reflected daylight, polished brass, clear amber glass and sharp refractive caustics.", "card": "/rendering/cards/daylight.webp", "basePrompt": "Crisp daylight with neutral whites and clean shadow boundaries", "controls": {"globalIllumination": 80, "subsurfaceScattering": 50, "ambientOcclusion": 50, "caustics": 80, "specular": 50, "detail": 60, "volumetrics": 20, "bloom": 10}, "custom": false, "drops_colour": false}, {"id": "portrait", "name": "Cinematic Portrait", "inspiration": "Arnold", "description": "Intimate low-key portrait, deep charcoal shadows, single warm side softbox, skin microtexture and fine flyaway fibers with subtle subsurface warmth.", "card": "/rendering/cards/portrait.webp", "basePrompt": "Low-key portrait shading with gentle highlight rolloff", "controls": {"globalIllumination": 60, "subsurfaceScattering": 90, "ambientOcclusion": 40, "caustics": 0, "specular": 50, "detail": 80, "volumetrics": 10, "bloom": 0}, "custom": false, "drops_colour": false}, {"id": "spectral", "name": "Spectral Glass", "inspiration": "Octane", "description": "Vivid cyan and violet spectral dispersion, luminous glass and dazzling prismatic caustic light ribbons on adjacent surfaces, deep midnight shadows.", "card": "/rendering/cards/spectral.webp", "basePrompt": "Spectral dispersion and jewel-like color separation", "controls": {"globalIllumination": 60, "subsurfaceScattering": 30, "ambientOcclusion": 30, "caustics": 90, "specular": 80, "detail": 90, "volumetrics": 40, "bloom": 80}, "custom": false, "drops_colour": false}, {"id": "natural", "name": "Natural Bounce", "inspiration": "Cycles", "description": "Earthy olive skylight, soft overcast neutral light, gently bounced diffuse light, matte fabric weave, subdued reflections and natural surface roughness.", "card": "/rendering/cards/natural.webp", "basePrompt": "Natural earthy shading with soft overcast gradients", "controls": {"globalIllumination": 80, "subsurfaceScattering": 60, "ambientOcclusion": 40, "caustics": 0, "specular": 30, "detail": 60, "volumetrics": 10, "bloom": 0}, "custom": false, "drops_colour": false}, {"id": "polish", "name": "Glossy Contrast", "inspiration": "Redshift", "description": "Glossy luxury finish, electric crimson rim light against a dark background, broad polished specular highlights and strong cool fill.", "card": "/rendering/cards/polish.webp", "basePrompt": "High contrast polished surfaces and colored edge lighting", "controls": {"globalIllumination": 60, "subsurfaceScattering": 40, "ambientOcclusion": 30, "caustics": 10, "specular": 80, "detail": 50, "volumetrics": 20, "bloom": 40}, "custom": false, "drops_colour": false}, {"id": "atmosphere", "name": "Volumetric Epic", "inspiration": "Unreal Engine", "description": "Dramatic blue hour, strong slanting golden sun shafts in cool blue volumetric mist, sharp rim silhouette and atmospheric depth.", "card": "/rendering/cards/atmosphere.webp", "basePrompt": "Cinematic separation of warm edges and cool depths", "controls": {"globalIllumination": 60, "subsurfaceScattering": 50, "ambientOcclusion": 30, "caustics": 10, "specular": 40, "detail": 70, "volumetrics": 90, "bloom": 30}, "custom": false, "drops_colour": false}, {"id": "soft", "name": "Soft Interior", "inspiration": "Corona", "description": "High key airy cream daylight, broad milky indirect bounce, pale limestone surroundings, soft penumbra and delicate pastel warmth.", "card": "/rendering/cards/soft.webp", "basePrompt": "Airy high-key shading with pale diffuse gradients", "controls": {"globalIllumination": 90, "subsurfaceScattering": 60, "ambientOcclusion": 30, "caustics": 10, "specular": 20, "detail": 50, "volumetrics": 10, "bloom": 20}, "custom": false, "drops_colour": false}, {"id": "layers", "name": "Atmospheric Detail", "inspiration": "Karma", "description": "Layered smoky turquoise atmosphere, suspended gold dust catching narrow directional light and intricate weathered, finely textured materials.", "card": "/rendering/cards/layers.webp", "basePrompt": "Layered atmospheric perspective and weathered surfaces", "controls": {"globalIllumination": 60, "subsurfaceScattering": 50, "ambientOcclusion": 40, "caustics": 0, "specular": 40, "detail": 90, "volumetrics": 80, "bloom": 40}, "custom": false, "drops_colour": false}, {"id": "studio", "name": "Precision Studio", "inspiration": "KeyShot", "description": "Clean pale silver studio sweep, reflective molded enamel and satin surfaces, precise rectangular softbox reflections, controlled product lighting.", "card": "/rendering/cards/studio.webp", "basePrompt": "Precise studio shading with clean softbox shapes", "controls": {"globalIllumination": 60, "subsurfaceScattering": 20, "ambientOcclusion": 30, "caustics": 0, "specular": 80, "detail": 30, "volumetrics": 0, "bloom": 0}, "custom": false, "drops_colour": false}, {"id": "ink", "name": "Stylized NPR", "inspiration": "", "description": "Bold indigo ink linework, flat cel-shaded planes, graphic two-tone shadows, dry brush hatching and printed gouache texture.", "card": "/rendering/cards/ink.webp", "basePrompt": "Ink contours, cel shading and dry brush hatching", "controls": {"globalIllumination": 20, "subsurfaceScattering": 0, "ambientOcclusion": 20, "caustics": 0, "specular": 10, "detail": 20, "volumetrics": 0, "bloom": 0}, "custom": false, "drops_colour": false}, {"id": "clay", "name": "Clay Render", "inspiration": "", "description": "Unpainted monochrome matte warm grey clay maquette across every object including eyes, hair and background, strong contact occlusion and sculpted tool marks.", "card": "/rendering/cards/clay.webp", "basePrompt": "Unpainted monochrome matte clay sculpture", "controls": {"globalIllumination": 70, "subsurfaceScattering": 0, "ambientOcclusion": 90, "caustics": 0, "specular": 0, "detail": 20, "volumetrics": 0, "bloom": 0}, "custom": false, "drops_colour": true}, {"id": "pbr", "name": "PBR Cinematic", "inspiration": "", "description": "Physically plausible wet materials, tiny rain droplets, detailed surface roughness, subtle Fresnel edge reflections, slate blue overcast storm light.", "card": "/rendering/cards/pbr.webp", "basePrompt": "Plausible material roughness and grazing-angle reflections", "controls": {"globalIllumination": 60, "subsurfaceScattering": 50, "ambientOcclusion": 40, "caustics": 10, "specular": 80, "detail": 90, "volumetrics": 20, "bloom": 10}, "custom": false, "drops_colour": false}, {"id": "miniature", "name": "Miniature Diorama", "inspiration": "", "description": "Handcrafted stop-motion miniature, tangible needle felt fibers, stitched textile seams, tiny model scenery, a shallow macro focal plane and warm practical lights.", "card": "/rendering/cards/miniature.webp", "basePrompt": "Handcrafted miniature texture and macro focus falloff", "controls": {"globalIllumination": 70, "subsurfaceScattering": 0, "ambientOcclusion": 50, "caustics": 0, "specular": 10, "detail": 70, "volumetrics": 10, "bloom": 10}, "custom": false, "drops_colour": false}]};
  let rsState: Record<string, unknown> = { schema: 1, mode: "off" };
  const rsGot = () => ({ state: rsState, resolved: null, warnings: [], locked: false, can_undo: false, can_redo: false });
  mockIPC((cmd, args) => {
    const a = (args ?? {}) as { action?: string; data?: Record<string, unknown> };
    switch (cmd) {
      case "library": {
        const x = (a.data ?? {}) as Record<string, unknown> & { id?: string };
        const lib = () => ({ items: refs, assign: { project: refs.filter((r) => r.kind !== "character").map((r) => r.id), scenes: {}, shots: {} } });
        if (a.action === "storyboard") return board;
        if (a.action === "keyframe_options") return Object.fromEntries(((x.shots as string[]) ?? []).map((id) => [id, { chosen: "assets/kf.png", options: [{ job: `k-${id}`, image: "assets/kf.png", model: "mock", provider: "fal", created: 1, rejected: false, check: null }], active: 0, failed: 0 }]));
        if (a.action === "pending_keyframes" || a.action === "thumbs") return {};
        if (a.action === "upsert") refs = x.id && refs.some((r) => r.id === x.id) ? refs.map((r) => (r.id === x.id ? { ...r, ...x } : r)) : [...refs, { id: `n${refs.length + 1}`, kind: "prop", name: "", files: [], notes: "", ...x } as (typeof refs)[number]];
        else if (a.action === "replace") refs = refs.map((r) => (r.id === x.id ? { ...r, files: [String(x.file)] } : r));
        else if (a.action === "delete") { gone = refs.find((r) => r.id === x.id) ?? gone; refs = refs.filter((r) => r.id !== x.id); }
        else if (a.action === "restore" && gone) { refs = [...refs, gone]; gone = null; }
        else if (a.action !== "library" && a.action !== "assign" && a.action !== "reset") return null;
        return lib();
      }
      case "previs": {
        const shot = String(a.data?.shot ?? "");
        if (a.action === "rehearse") return { shot, version: 1, video: "previs/video.mp4", seconds: 4, start: 11, end: 19, planned: 11, song: null, notes: ["The last 4.00 s of the shot have no rough picture."], lyrics: [], cues: [], stills: [] };
        if (a.action === "compare") return { shot, version: 1, rough: "previs/video.mp4", seconds: 4, review: "not run", takes: [{ id: "t1", model: "happywan/video", video: "generations/take.mp4", sent: { route: "video", version: 1 } }] };
        return a.action === "inspect" ? null : { shot, current: 1, route: a.action === "route" ? a.data?.route : "planning", olderTakes: 0, items: [], versions: [{ v: 1, cameraWords: "The camera pushes in, then pans left.", name: "rough.mp4", video: "previs/video.mp4", missing: false, stills: [], added: 1, source: "video", camera: false, seconds: 4, shotSeconds: 8, width: 1280, height: 720, fps: 24, frames: 96, warnings: [], cues: [], assignments: [] }] };
      }
      case "overlays": {
        const x = (a.data ?? {}) as Record<string, unknown> & { id?: string };
        if (a.action === "update") overlays = overlays.map((o) => (o.id === x.id ? { ...o, ...x } : o));
        else if (a.action === "add") overlays = [...overlays, { id: `o${overlays.length + 5}`, kind: "text", text: "Your text", enabled: true, placed: true, anim: "fade", ...x }];
        else if (a.action === "remove") overlays = overlays.filter((o) => o.id !== x.id);
        return a.action === "history" ? { can_undo: false, can_redo: false } : overlays;
      }
      case "golden": if (a.action === "changes") return { has_take: true, same: false, take: { id: "j4", model: "kling", created: 1 }, note: "", changes: [
        { kind: "first_frame", text: "The keyframe is no longer the first frame (it goes as a reference picture)." }, { kind: "audio", text: "The song's vocal is now sent for the mouth to follow." },
        { kind: "prompt_removed", text: "Sege lifts his head toward the door." }, { kind: "prompt_added", text: "Sege throws the door open, breath held." }] };
        return null;
      case "frames": {
        const asked = ((a.data ?? {}) as { shots?: string[] }).shots ?? ["S01-04"];
        const each = <T,>(v: T) => Object.fromEntries(asked.map((id) => [id, v]));
        if (a.action === "get") return each({ start: "assets/kf.png", start_mode: "keyframe", end: null, end_mode: "own", end_state: "", next: "S01-05", prev: "S01-03", next_has_start: false });
        if (a.action === "options") return each({ chosen: null, options: [], active: 0 });
        if (a.action === "support") return { title: "Seedance 2 Reference to Video", shots: each({ model: "bytedance/seedance-2.0/image-to-video", swapped: true, supports_end: true, proven: false, end: null }) };
        if (a.action === "extend_info") return { shot: "S01-04", can_extend: true, advice: ["This shot changes who or what is on screen. Set an end frame (Frames, “where it lands”) with the changed look: a model that is shown where the shot must end completes the change, which extending alone will not."],
          shot_seconds: 12, take_seconds: 8, short_seconds: 4, model_longest: 8, take: "j4", source_take: "j4", provider: "fal", model: "bytedance/seedance-2.0/reference-to-video", suggest_seconds: 4, will_cover: 12, estimate_usd: 0.9, lip_synced: false }; return null;
      }
      case "supervisor": case "media": return a.action === "list" ? [] : null;
      case "shot_sound": return soundCall(a);
      case "routing": if (a.action === "pick") return { provider: "fal", model: "bytedance/seedance-2.0/reference-to-video", label: "Seedance 2 Reference to Video" };
        return a.action === "models" ? { video: [
        { label: "Kling", provider: "fal", model: "kling", price_usd: 0.7, verified: true }, { label: "Veo 3.1", provider: "fal", model: "veo", price_usd: 0.75, verified: true },
        { label: "Seedance 2", provider: "kie", model: "bytedance/seedance-2", price_usd: 0.82, verified: true }, { label: "MiniMax Hailuo 2.3", provider: "fal", model: "hailuo", price_usd: null, verified: true }] } : null;
      case "performance": return { profiles: [{ id: "natural", label: "Natural", blurb: "Truthful, everyday acting. Small motivated gestures; the default." },
        { id: "expressive", label: "Expressive", blurb: "Open and readable. Clear faces and gestures, still grounded." }], default: "natural", scenes: {}, characters: {}, shots: {}, set: false, dance: {} };
      case "camera": if (a.action === "vocab") return Object.fromEntries(["size", "angle", "movement", "lens", "lighting", "focus", "energy"].map((g) => [g, { label: g[0].toUpperCase() + g.slice(1), terms: [{ id: "a", label: "Option A", video_only: false }, { id: "b", label: "Option B", video_only: false }] }]));
        if (a.action === "get") return { picked: {}, detected: {}, director: { energy: "gentle" }, effective: { framing: "extreme close-up", lens: "", movement: "" }, changed_since_take: false };
        if (a.action === "suggest") return { count: 2, note: "", shots: [
        { shot: "S01-04", emotion: "dread", intensity: 8, why: "Fear and unease read in deep shadow and a camera that creeps closer.", proposals: [{ group: "lighting", term: "lowkey", label: "Low key / chiaroscuro", wording: "" }, { group: "movement", term: "push", label: "Slow push in", wording: "" }, { group: "angle", term: "dutch", label: "Tilted (Dutch)", wording: "" }] },
        { shot: "S02-02", emotion: "joy", intensity: 6, why: "Joy reads in warm, open light and a camera that floats.", proposals: [{ group: "lighting", term: "golden", label: "Golden hour", wording: "" }] }] };
        return a.action === "suggest_apply" ? { changed: [] } : null;
      case "direction_library": return a.action === "list" ? { directions: [{ id: "french-new-wave", name: "French New Wave", region: "Europe", origin: "France · 1960s cinema", tags: ["romantic"], genres: [], bpm: [90, 140], energy: "mid", summary: "Jump cuts, street shooting, lovers talking in cafés and running through Paris; cool and free.", camera: "", light: "", palette: ["amber", "teal", "gold"], editing: "", movement: "", design: "", look: "", acting: "" },
        { id: "americana-road", name: "Americana Road Movie", region: "Americas", origin: "USA · road movie", tags: ["melancholic"], genres: [], bpm: [90, 140], energy: "mid", summary: "Open highways, diners, motel neon and dust; freedom and loneliness in wide screen.", camera: "", light: "", palette: ["amber", "teal", "gold"], editing: "", movement: "", design: "", look: "", acting: "" },
        { id: "one-take", name: "One-Take Performance", region: "Global", origin: "Music video tradition", tags: ["intimate"], genres: [], bpm: [90, 140], energy: "mid", summary: "The whole song as one continuous move around the performer: no cuts, pure presence.", camera: "", light: "", palette: ["amber", "teal", "gold"], editing: "", movement: "", design: "", look: "", acting: "" },
        { id: "stop-motion", name: "Handmade Stop Motion", region: "Europe", origin: "Craft animation tradition", tags: ["gentle"], genres: [], bpm: [90, 140], energy: "mid", summary: "Felt, clay and paper worlds built by hand; visible fingerprints and charm.", camera: "", light: "", palette: ["amber", "teal", "gold"], editing: "", movement: "", design: "", look: "", acting: "" },
        { id: "wuxia", name: "Wuxia Poetry", region: "Asia", origin: "China · martial-arts cinema", tags: ["romantic"], genres: [], bpm: [90, 140], energy: "mid", summary: "Swordplay as dance: bamboo forests, flowing silk, colour-coded chapters and weightless motion.", camera: "", light: "", palette: ["amber", "teal", "gold"], editing: "", movement: "", design: "", look: "", acting: "" },
        { id: "lagos-nights", name: "Lagos Nights", region: "Africa", origin: "Nigeria · Afrobeats video", tags: ["romantic","joyful"], genres: [], bpm: [90, 140], energy: "mid", summary: "Warm, glossy city nights: rooftops, danfo lights, fashion-forward friends, easy swagger and romance.", camera: "", light: "", palette: ["amber", "teal", "gold"], editing: "", movement: "", design: "", look: "", acting: "" }], current: null } : a.action === "match" ? { song: { bpm: 120, energy: "mid", moods: ["building", "intimate"] }, matches: ["french-new-wave", "americana-road", "one-take", "stop-motion", "wuxia", "lagos-nights"].map((id, i) => ({ id, score: 0.8 - i * 0.05, why: ["tempo 120 BPM fits", "mid energy", "mood: romantic"] })) } : null;
      case "rendering":
        if (a.action === "registry") return rsReg;
        if (a.action === "preview") return { active: rsState.mode === "on", before: String(a.data?.text ?? ""), after: String(a.data?.text ?? "") + " Rendering and shading: Pronounced spectral dispersion and jewel-like colour separation.", added: "Pronounced spectral dispersion and jewel-like colour separation.", avoid: "", skipped: [], left_out: [], preset: "Spectral Glass" };
        if (a.action === "set") { rsState = { ...rsState, ...(a.data ?? {}), schema: 1 }; if (a.data?.preset && !a.data?.mode) rsState.mode = "on"; }
        return rsGot();
      case "rerender": return a.action === "plan" ? { model: "Nano Banana 2", provider: "kie", variants: 1, usd_est: 0.04, words: "Matte sculpted surfaces with soft contact shadows.", avoid: "", skipped: [], conflicts: [], limits: ["Keeping the people, pose, costume, camera and setting the same is attempted, not guaranteed."] } : { queued: 1 };
      case "ai_governance": {
        if (a.action === "standing") return { agreement: { signed: true, room_usd: 31.4, cap_usd: 40, uncertain: 0 }, unattended: { on: false, now_allowed: false, spent_today_usd: null, daily_cap_usd: null }, proposals_waiting: 2, last_agent_call: Math.floor(Date.now() / 1000) - 5400, last_agent: "agent:claude" };
        if (a.action === "activity") { const n = Math.floor(Date.now() / 1000); return { total: 4, recorded_usd: 1.56, note: "Prices appear only where the provider reported one; a blank price is not zero.", rows: [
          { t: n - 600, who: "you, in the upscale window", what: "upscale take S02-03", detail: "kie-topaz-video, ready", usd: 0.32, source: "upscale" },
          { t: n - 3600, who: "an unattended run", what: "image for S05-01", detail: "Seedream 4.5, ready", usd: 0.04, source: "generation" },
          { t: n - 5400, who: "agent:claude", what: "proposed render_shots", detail: "pending: retake the chorus", usd: 1.2, source: "proposal" },
          { t: n - 7200, who: "chat", what: "set_take_window", detail: "proposed", usd: null, source: "agent" }] }; }
        const P = (id: string, label: string, spends: string, extra: Record<string, string> = {}) => ({ id, label, uses_ai: true, what: "What it does, in a sentence.", sends: "Your words go to the AI model you chose in Settings.", changes: "Suggestions wait for your Apply.", spends, spend_note: "A render is always a suggestion that shows its price.", approval: "Apply on each suggestion.", undo: "Undo my changes.", log: "agent/log.jsonl", ...extra });
        return { parts: [P("assistant", "Assistant and Director chat", "never"), P("agent_api", "An outside AI program (MCP or local HTTP)", "price first"), P("watch_film", "Watch my film", "price first", { sends: "The film itself: a 640x360 preview clip to Google." }), P("autonomy", "Unattended batches", "inside a signed cap, pictures only")] };
      }
      case "enhance_advice": return { target: [1920, 1080], measured: 18, compared: true, total_usd: 0.32, unpriced: 1, originals: { kept: 2, missing: [] }, note: "This only advises. An upscale is added beside the original and can be undone; each one shows its price and waits for your click.",
        findings: [
          { shot: "S02-03", kind: "take", job: "j7", size: [960, 540], problems: ["small"], why: "smaller than the export size, so it would be stretched", factor: 2, tool: { id: "kie-topaz-video", label: "Topaz · video", provider: "kie" }, usd: 0.32, basis: "$0.04/s x 8.0s (Kie's list price)", needs_key: false },
          { shot: "S05-01", kind: "take", job: "j12", size: [1920, 1080], problems: ["soft"], why: "much softer than the film's usual shot", factor: 2, tool: { id: "kie-topaz-video", label: "Topaz · video", provider: "kie" }, usd: null, basis: null, needs_key: false }] };
      case "upscale": {
        if (a.action === "tools") { const media = (a.data as { media?: string } | undefined)?.media;
          return { tools: [
            { id: "kie-topaz-image", provider: "kie", model: "topaz/image-upscale", media: "image", label: "Topaz · picture", blurb: "Topaz Gigapixel quality: the usual first choice for faces and detail. 2× or 4×.", ready: true, factors: [2, 4] },
            { id: "kie-recraft-image", provider: "kie", model: "recraft/crisp-upscale", media: "image", label: "Recraft · crisp", blurb: "Clean, crisp edges; good for illustration and 3D renders.", ready: true, factors: [2, 4] },
            { id: "kie-topaz-video", provider: "kie", model: "topaz/video-upscale", media: "video", label: "Topaz · video", blurb: "Topaz Video AI quality for a finished take. 2× or 4×.", ready: true, factors: [2, 4] },
            { id: "fal-clarity-image", provider: "fal", model: "fal-ai/clarity-upscaler", media: "image", label: "Clarity · picture (fal)", blurb: "Adds fine detail while it enlarges.", ready: false, factors: [2, 4] },
            { id: "topaz-image", provider: "topaz", model: "Standard MAX", media: "image", label: "Topaz · upscale (your Topaz key)", blurb: "Bigger and sharper, with your choice of Topaz model.", ready: true, factors: [2, 4], models: [{ id: "Standard MAX", name: "Standard Max", note: "The best all-round choice" }, { id: "Wonder", name: "Wonder", note: "Generative: rebuilds fine detail" }, { id: "CGI", name: "Art and CGI", note: "Animation, 3D renders and illustration" }] },
            { id: "topaz-sharpen", provider: "topaz", model: "Standard", media: "image", label: "Topaz · sharpen (your Topaz key)", blurb: "Fixes softness and blur. Same size.", ready: true, factors: [1], models: [{ id: "Standard", name: "Standard", note: "General softness" }, { id: "Portrait", name: "Portrait", note: "Faces" }] },
            { id: "topaz-video", provider: "topaz", model: "prob-4", media: "video", label: "Topaz · video (your Topaz key)", blurb: "Your choice of Topaz model, and smoother motion if you want it. Shows the price first.", ready: true, factors: [2, 4], smooth: 60, models: [{ id: "prob-4", name: "Proteus", note: "The best all-round choice" }, { id: "iris-3", name: "Iris", note: "Faces" }] },
          ].filter((t) => !media || t.media === media) }; }
        if (a.action === "status") return { runs: [], upscaled_keyframes: [] };
        return { id: "u1", state: "ready", kind: "keyframe", shot: "S01-04", output: "x.png", error: null, cost: null };
      }
      case "local_models": {
        if (a.action === "test") return { ok: true, model: "qwen2.5vl:7b", seconds: 1.8, answer: (a.data as { vision?: boolean })?.vision ? "Red on the left and blue on the right." : "ready", vision: !!(a.data as { vision?: boolean })?.vision, saw: true };
        const rec = (name: string, role: string, size_gb: number, why: string, fit: string, installed = false) => ({ name, role, size_gb, why, installed, fit, fit_note: "" });
        return { installed: { ollama: "C:/Ollama", lmstudio: null, lms: null }, brain: { provider: "ollama", model: "qwen2.5vl:7b", vision_model: "qwen2.5vl:7b" },
          hardware: { summary: "NVIDIA GeForce RTX 3060 with 12 GB of video memory, 34.2 GB memory", ram_gb: 34.2, disk_free_gb: 412.6, model_gb: 12, kind: "gpu", gpus: [], gpu: null },
          ollama: { running: true, models: [{ name: "qwen2.5vl:7b", size_gb: 6, vision: true, fit: "great" }, { name: "llama3.1:8b", size_gb: 4.9, vision: false, fit: "great" }] },
          ollama_loaded: [{ name: "qwen2.5vl:7b", gb: 7.4, gpu_gb: 7.4 }], lmstudio: { running: false, models: [] }, comfyui: { connected: true, device: "NVIDIA GeForce RTX 3060", workflows: [] },
          recommended: [rec("gemma3:12b", "both", 8.1, "Strong writing, and it can see images.", "great"), rec("llama3.2-vision:11b", "both", 7.8, "Good at describing pictures; plans well too.", "great"),
            rec("qwen2.5vl:7b", "both", 6, "Plans and sees: directions, Director, keyframe and continuity checks.", "great", true), rec("qwen3:14b", "planning", 9.3, "Better plans and structure than the 8B; can't see images.", "great"),
            rec("mistral-small3.1", "both", 15, "Plans and sees with a very good eye; needs a big graphics card.", "slow"), rec("gemma3:27b", "both", 17, "The best local writer here, and it sees images; needs a big graphics card.", "slow")] };
      }
      case "comfy_setup": {
        if (a.action === "health") return { url: "http://127.0.0.1:8188", connected: true, version: "0.3.60", device: "NVIDIA GeForce RTX 3060", vram_gb: 12, vram_free_gb: 4.6, running: 0, waiting: 0,
          advice: ["Only 4.6 GB of the card is free: another program (often an Ollama model) is holding it. Settings → Models on this computer → Free memory."] };
        if (a.action === "test") return { ok: true, seconds: 6.4, url: "" };
        if (a.action === "detect") return { running: [{ url: "http://127.0.0.1:8188", device: "NVIDIA GeForce RTX 3060", vram_gb: 12, version: "0.3.60" }], installs: [], configured_url: "http://127.0.0.1:8188" };
        return { url: "http://127.0.0.1:8188", templates: [], workflows: [] };
      }
      case "custom_frame": {
        const act = a.action;
        if (act === "state") return { shots: shots.slice(0, 12).map((x) => ({ id: x.id, start: x.start, end: x.end, intro: false, custom: false, performers: x.performers ?? [], neighbour: "", generated: false })), min: 0.5, max: 15, keep: 1, cast: ["Sege", "Amara"] };
        return { shot: "S01-01c1", plan: "production", start: 0, end: 3, trimmed: null, split: null, mode: "colour", keyframe: false };
      }
      case "compose": {
        if (a.action === "models") { const c = (model: string, title: string, rec: number | null = null) => ({ provider: "kie", model, title, category: "video", sees: true, text: false, rec, fresh: false });
          return { start_end: [c("bytedance/seedance-2", "Bytedance · Seedance 2.0", 0), c("bytedance/seedance-2-fast", "Bytedance · Seedance 2.0 Fast", 1), c("kling-3.0/video", "Kling · Kling 3.0", 2), c("hailuo/02-image-to-video-standard", "Hailuo · 02 Standard")],
            references: [c("bytedance/seedance-2", "Bytedance · Seedance 2.0", 0), c("happyhorse/reference-to-video", "HappyHorse · Reference to Video")], motion: [c("kling/motion-control-v3", "Kling · Kling 3.0 Motion Control", 0), c("kling/motion-control", "Kling · Kling 2.6 Motion Control", 1), c("wan/2-2-animate-move", "Wan · Animate Move")] }; }
        if (a.action === "queue_motion") return [];
        if (a.action === "library_list" || a.action === "library_rename" || a.action === "library_remove") { const px = (c: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="135"><rect width="240" height="135" fill="${c}"/><circle cx="120" cy="45" r="16" fill="#ffffff55"/><rect x="95" y="65" width="50" height="60" rx="14" fill="#ffffff44"/></svg>`)}`;
          return [{ id: "a1b2c3d4e5", name: "Slow waltz", seconds: 12.4, width: 1080, height: 1920, added: 2, thumb: px("#3b4a63") }, { id: "f6a7b8c9d0", name: "Chorus dance, big arms", seconds: 8, width: 1280, height: 720, added: 1, thumb: px("#63503b") }]; }
        if (a.action === "library_add") return { id: "a1b2c3d4e5", name: "Slow waltz", seconds: 12.4, width: 1080, height: 1920, added: 2, thumb: null, already: false };
        if (a.action === "library_use") return { shot: "S01-04", shot_seconds: 2, video: "media/dance.mp4", video_seconds: 12.4, image: "assets/kf.png", image_is_start: true, orientation: "video", quality: "pro", background: "video", note: "", notes: [], ready: true, missing: [], prompt: { mode: "auto", text: "", only: false } };
        if (a.action === "prompt_set") return { mode: "auto", text: "", only: false, ...(a.data as object) };
        if (a.action === "prompt_lint") { const txt = String((a.data as { text?: string }).text ?? ""); return { limit: 20000, seconds: 2, issues: txt.trim() ? [{ level: "tip", text: "Looks good: it says what happens, in order, and fits the length." }] : [{ level: "problem", text: "Nothing written yet. Say what happens between the first picture and the last." }] }; }
        if (a.action === "prompt_recipes") return [{ id: "absorb", title: "Dissolves into light, absorbed", blurb: "One figure dissolves into a bright light that is drawn into another.", text: "Sege and Older Sege stand close, Sege held in Older Sege's arms. A soft, bright light begins to glow in Older Sege's chest and slowly grows. Sege dissolves into the light, which is drawn gently into Older Sege's chest. The glow fades until only Older Sege remains, still and calm." },
          { id: "age", title: "Ages in front of us", blurb: "The same person, older, with no cut.", text: "Sege stays in place, looking ahead. Slowly and continuously, time passes on Sege's face." }];
        if (a.action === "prompt_write") return { prompt: "Little Sege and Older Sege embrace. A bright light glows in Older Sege's chest and Little Sege dissolves into it, drawn into his heart. The light fades and Older Sege stands calm.", why: "Read as a farewell by absorption: one cause (the light), one effect (Little Sege dissolves into it).", tips: ["Make the shot at least 6 seconds so the light has time to build."], source: "ai", issues: [] };
        if (a.action === "final_get") { const t = "Two figures embrace in a bare room. Look: stylised 3D animation. No on-screen text."; return { kind: (a.data as { kind?: string }).kind ?? "video", auto: t, edited: "", sent: t, negative: "text, subtitles, watermark", chars: t.length, limit: 2500, blocks: [], model: "Mock model", references: ["Sege (character)"] }; }
        if (a.action === "final_set") return { kind: "video", edited: String((a.data as { text?: string }).text ?? "") };
        if (a.action === "prompt_preview") return { prompt: String((a.data as { text?: string }).text || "Two figures embrace in a bare room. Characters: Sege; Older Sege. Camera: medium. Look: stylised 3D animation. No on-screen text, no subtitles, no watermark."), chars: 160, limit: 20000, left_out: [] };
        const st = (a.data as { video_path?: string }) ?? {};
        return { shot: "S01-04", shot_seconds: 2, video: st.video_path ? "media/dance.mp4" : null, video_seconds: st.video_path ? 6 : null, image: "assets/kf.png", image_is_start: true, orientation: "video", quality: "pro", background: "video", note: "",
          notes: st.video_path ? ["The motion video is 6 s but the shot is 2 s: the take will be trimmed to the shot when the film is built."] : [], ready: !!st.video_path, missing: st.video_path ? [] : ["a motion video"], prompt: { mode: "auto", text: "", only: false } };
      }
      case "comfy_install": return { dest: "C:/Users/you/PULSEFRAME ComfyUI", source: "github.com/comfyanonymous/ComfyUI (releases)", ok: true, reason: "", warnings: [], gpu: "NVIDIA GeForce RTX 3060", vendor: "nvidia", vram_gb: 12, tag: "v0.39.0",
        asset: { name: "ComfyUI_windows_portable_nvidia.7z", size: 2003629308, url: "", sha256: null }, download_gb: 2.0, need_gb: 12.8, free_gb: 640.9 };
      case "providers": return { providers: [], comfyui: { url: "http://127.0.0.1:8188", connected: !new URLSearchParams(location.search).has("nocomfy"), device: "NVIDIA GeForce RTX 3060", workflows: [] } };
      case "lighting": {
        if (a.action === "apply") return { changed: ["S01-01", "S01-02"], skipped: ["S01-03"], undo: true };
        if (a.action === "undo") return { restored: ["S01-01", "S01-02"], more: false };
        const d = (term: string, label: string, kelvin: number, level: number, wording: string) => ({ term, label, kelvin, contrast: "", level, key: "", accent: "", motion: "steady", practical: false, haze: false, wording });
        const row = (shot: string, scene: number, start: number, end: number, mood: string, label: string, design: ReturnType<typeof d>, why: string, extra = {}) => ({ shot, scene, start, end, section: "verse", mood, label, valence: 0, arousal: 0.4, intensity: 5, confidence: 0.8, also: [], held: false, user_set: false, director: "", design, why, ...extra });
        return { count: 5, user_set: 1, shots: [
          row("S01-01", 1, 0, 2, "loneliness", "Loneliness", d("lowkey", "Low key / chiaroscuro", 6200, 1, "low-key chiaroscuro lighting, deep shadows and a single pool of light; cold colour (about 6200 K); key a single small source far from the subject; gentle contrast; colour accents: cold blue, a lone warm window; visible practical lamps in frame"), "Loneliness (read from the feeling and words of the shot; the song is quiet here) → low key / chiaroscuro, cold, gentle contrast."),
          row("S01-02", 1, 2, 4.5, "loneliness", "Loneliness", d("lowkey", "Low key / chiaroscuro", 6200, 1, "low-key chiaroscuro lighting"), "Loneliness, held steady to keep the scene's light.", { held: true }),
          row("S01-03", 1, 4.5, 6.5, "grief", "Grief", d("overcast", "Soft overcast", 7000, 1, "soft overcast light, flat and grey"), "Grief (read from the feeling and words of the shot) → soft overcast, cold, gentle contrast.", { user_set: true }),
          row("S01-04", 2, 6.5, 8.5, "hope", "Hope", d("golden", "Golden hour", 4500, 2, "golden hour sunlight, warm low rays and long shadows; neutral colour (about 4500 K); key rising from behind the subject; moderate contrast; a little haze to give the light shape"), "Hope (read from the song and the performance; the song is loud here) → golden hour, neutral, moderate contrast."),
          row("S01-05", 2, 8.5, 11, "triumph", "Triumph", d("rim", "Rim / backlit", 5000, 3, "strong rim light and backlight outlining the subject; strong contrast"), "Triumph (read from the feeling and words of the shot; the song is loud here) → rim / backlit, neutral, strong contrast.")],
          scenes: [{ scene: 1, heading: "INT. ROOM - NIGHT", from: "Loneliness", to: "Grief", arc: "Loneliness → Grief", terms: ["lowkey", "overcast"] }, { scene: 2, heading: "EXT. ROOF - DAWN", from: "Hope", to: "Triumph", arc: "Hope → Triumph", terms: ["golden", "rim"] }] };
      }
      case "ai_brain": {
        if (a.action === "models") return { base_url: "https://openrouter.ai/api/v1", models: ["meta/free-one:free", "deepseek/deepseek-chat-v3.1", "google/gemini-2.5-flash", "openai/gpt-4.1-mini", "openai/gpt-5"],
          vision_capable: ["google/gemini-2.5-flash", "openai/gpt-4.1-mini", "openai/gpt-5"], structured: ["deepseek/deepseek-chat-v3.1", "google/gemini-2.5-flash", "openai/gpt-4.1-mini", "openai/gpt-5"],
          prices: { "meta/free-one:free": { in: 0, out: 0 }, "deepseek/deepseek-chat-v3.1": { in: 0.2, out: 0.8 }, "google/gemini-2.5-flash": { in: 0.3, out: 2.5 }, "openai/gpt-4.1-mini": { in: 0.4, out: 1.6 }, "openai/gpt-5": { in: 1.25, out: 10 } } };
        if (a.action === "set") return { provider: "openai", base_url: "", model: "", vision_model: "", ...(a.data as object) };
        if (a.action === "test") return { model: "google/gemini-2.5-flash", seconds: 1.4, sample: { shot: "A slow push toward the open door.", energy: 6 } };
        return { provider: "openai", base_url: "", model: "", vision_model: "" };
      }
      case "track": return { checked_now: 0, models: [
        { provider: "fal", model: preview.manifest.model, takes: 7, failed: 2, failures: { service: 2 }, cost: 4.9, reviews: { good: 4, needs_attention: 1 }, sound: { in_time: 3, own_audio: 1 }, sung: 4 },
        { provider: "kie", model: "bytedance/seedance-2", takes: 3, failed: 0, failures: {}, cost: 2.46, reviews: {}, sound: {}, sung: 0 }] };
      case "dance": return { dance_shots: 3, clean: 1, note: "", shots: [
        { shot: "S01-04", start: 4, end: 8, framing: "wide shot", issues: [] },
        { shot: "S02-02", start: 20, end: 21, framing: "close-up", issues: [{ kind: "close", text: "The frame is close-up: the body, which is the dance, is mostly out of shot.", fix: "Use a wide or full-body frame for this shot." }, { kind: "short", text: "The shot is only 1.0 s: too short for a move to read.", fix: "Make it at least 1.5 s, or merge it with a neighbour." }] },
        { shot: "S03-01", start: 30.3, end: 34, framing: "full shot", issues: [{ kind: "off_beat", text: "The cut lands 0.20 s away from the nearest beat (30.50 s).", fix: "Move the start of the shot to 30.50 s." }] }] };
      case "acting": {
        const secs = ["Intro 1", "Verse 1", "Chorus 1", "Verse 2", "Chorus 2", "Outro 1"];
        if (a.action === "beats_get") return { shot: (a.data as { shot?: string } | undefined)?.shot ?? "S01-04", seconds: 2.5, source: "director", beats: [
          { t0: 0, t1: 1, what: "Sege glances at the door, then back to Amara", eyes: "door, then Amara", breath: "held" },
          { t0: 1, t1: 2.5, what: "His shoulders drop as he decides to speak", face: "a small, unsure smile", hands: "the tablet slips against his hip" }] };
        if (a.action === "beats_estimate") return { calls: 1, usd: 0.007, local: false, note: "A rough estimate from the size of the request; your provider's own price applies.", shots: ["S01-04"] };
        if (a.action === "arc_estimate") return { calls: 1, usd: 0.012, local: false, note: "A rough estimate from the size of the request; your provider's own price applies.", characters: ["Sege", "Amara"] };
        return { business: { Sege: [{ when: "nervous", do: "taps the tablet's edge with his thumb" }, { when: "proud", do: "lifts his chin and half-smiles" }], Amara: [] }, beats_shots: ["S01-04"],
          arc: { sections: secs, characters: ["Sege", "Amara"], arcs: {
            Sege: { source: "director", points: [{ section: "Intro 1", emotion: "guarded", intensity: 3, note: "" }, { section: "Verse 1", emotion: "uneasy", intensity: 5, note: "" },
              { section: "Chorus 1", emotion: "cornered", intensity: 8, note: "" }, { section: "Chorus 2", emotion: "relieved", intensity: 6, note: "" }, { section: "Outro 1", emotion: "warm", intensity: 3, note: "" }] },
            Amara: { source: null, points: [] } } } };
      }
      case "layer_kit": return { styles: [], templates: [] };
      case "backups": return [];
      case "list_projects": return [{ dir: "mock", title: "Exit Plan", state: "analyzed", modified: Date.now() / 1000, song: "song.wav" }];
      case "load_project": return noScript
        ? { dir: "mock", project: { ...project, look: { style: "auto" } }, song_path: url("song.wav"), song_map, production: null, directed: null, jobs: [], concepts }
        : { dir: "mock", project, song_path: url("song.wav"), song_map, production, directed: null, jobs, keyframes: { production: { "S01-04": "project:../rendering/cards/feature.webp" } } };
      case "key_status": return { openai: true, fal: true, kie: false, google: false };
      case "set_keyframe": return null;
      case "add_reference": case "remove_reference": return { cast: { Sege: "x.png" } };
      case "director_command": return new Promise((r) => setTimeout(() => r({ id: "c1", summary: "The second chorus is redirected with stronger physical urgency, faster camera language and higher performance intensity.", not_done: "", changed: ["S07-01", "S07-02", "S07-03", "S07-04"] }), 900));
      case "undo_command": return { id: "c1", restored: [] };
      case "render_preview": return { ...preview, manifest: { ...preview.manifest, title: ({ "bytedance/seedance-2.0/reference-to-video": "Seedance 2.0", "kling/v4/reference-to-video": "Kling 4" } as Record<string, string>)[(args as { model?: string } | undefined)?.model ?? ""] ?? preview.manifest.title }, inputs: [
        { role: "first_frame", label: "Starts from this frame (your approved keyframe)", path: "assets/keyframes/S01-04.png", sent: true },
        { role: "reference", label: "reference for Sege", path: "assets/refs/character_sege.png", sent: false },
        { role: "reference", label: "reference for Amara", path: "assets/refs/character_amara.png", sent: false },
        { role: "audio", label: "The song's vocal under this shot, for Sege to follow", path: null, sent: true }] };
      case "render_catalog": return [{ provider: "fal", model: preview.manifest.model, title: preview.manifest.title, category: "image-to-video" },
        { provider: "fal", model: "bytedance/seedance-2.0/reference-to-video", title: "Seedance 2.0 Reference To Video", category: "image-to-video", rec: 1, video: true },
        { provider: "fal", model: "kling/v4/reference-to-video", title: "Kling 4 Reference To Video", category: "image-to-video", rec: 2, video: true, fresh: true },
        { provider: "fal", model: "fal-ai/kling-video/v3/turbo/pro/image-to-video", title: "Kling 3.0 Turbo Pro", category: "image-to-video", rec: 3 }];
      case "queue_render": return [];
      case "confirm_spend": return "devmock-token";
      case "spend_plan": return { provider: "fal", kind: "video", shots: [], free: false };
      case "instruments": return { declared: [], to_confirm: ["saxophone"], heard: ["bass", "drums"], listened: true, name_candidates: ["saxophone", "trumpet", "flute"], unnamed: [{ shot: "S04-01", start: 40, end: 46, level: 0.7 }], skipped: [],
        shots: [{ shot: "S02-03", scene: 2, start: 14, end: 22.5, instrument: "bass", cue: "Show the bassist's fingers on the bass guitar strings.", reason: "The bass is clearly playing here, and nobody in the shot is shown playing it.", applied: false, source: "heard", level: 0.9,
          insert: { state: "suggested", player: "Sege", players: ["Sege", "Amara"], length: 2.5, prompt: "Extreme close-up of Sege's hands playing the bass.", frame: null } }] };
      case "keyframe_check": return { checked: 6, total: 6, ok: false, faces_compared: false, cast: { name: "yellow", amount: 0.09 }, findings: [
        { id: "cast", level: "fix", title: "The whole film leans yellow", shots: ["S01-01", "S01-02", "S01-03"], fix: "neutralise", applied: false, reroll: ["S01-01", "S01-02", "S01-03"], reroll_note: "neutral white balance",
          advice: "Nearly every picture has the same yellow tint, so the video will too. Neutralise it when you export (free; your pictures are not changed), or make the stills again with the clean-image wording, which asks the model for true whites." }] };
      case "advisor": {
        if (a.action === "direct") return { aspect: "21:9", flagged: 2, caps_checked: ["2026-12-18"], shots: [
          { shot: "S02-03", scene: 2, kinds: ["close-up"], seconds: 6, best: { label: "Seedance 2", provider: "kie", model: "bytedance/seedance-2" }, current: { label: "HappyHorse 1.1", provider: "fal", model: "alibaba/happy-horse/v1.1/image-to-video" }, changes_model: true, current_hard: [], current_soft: ["takes no reference pictures: 3 would be left out (Sege, Amara, Bar set); the start picture has to carry the look"], options: 4 },
          { shot: "S05-01", scene: 5, kinds: ["transformation"], seconds: 5, best: { label: "Kling 3.0", provider: "kie", model: "kling-3.0/video" }, current: { label: "HappyHorse 1.1", provider: "fal", model: "alibaba/happy-horse/v1.1/image-to-video" }, changes_model: true, current_hard: ["takes no end picture"], current_soft: [], options: 3 }],
          not_connected: [{ label: "Muse Video 2", provider: "meta", note: "Not connected in this app: it needs its own key (kept in Settings, never in chat) and its own request path. Nothing here can render with it yet." }, { label: "RunningHub", provider: "runninghub", note: "A hosting platform, not one model; its video request fields were not read." }] };
        if (a.action === "advise") return { generated_at: "2026-12-18 10:00", budget_usd: null, retry_rate: { economy: 0.4, standard: 0.25, premium: 0.15 }, basis: { charged: "what this model really cost here before", listed: "the provider's published price" }, plans: {
          balanced: { label: "Balanced", video_usd: 14.5, keyframe_usd: 3.2, retries_usd: 3.4, total_usd: 21.1, per_scene: {}, image_model: { label: "Nano Banana", provider: "kie", model: "google/nano-banana-edit", price_usd: 0.04, price_basis: "charged" }, models_used: { "Kling": 18 }, unmet: [], reused: 4, keys_missing: [], notes: [], over_budget: false, shots: [] } } };
        return null;
      }
      case "stylebible": {
        if (a.action === "dna") return { look: { id: "claymation", name: "Claymation", words: "" }, bible: { filled: ["palette", "lighting"], empty: ["proportions", "materials", "animation", "notes"], text: {} },
          other_looks: { scenes: 1, shots: 0 }, model: { policy: "locked", baseline: "Nano Banana on kie" },
          people: [{ id: "sege", name: "Sege", pictures: 3, in_shots: true, look: "match" }, { id: "amara", name: "Amara", pictures: 2, in_shots: true, look: "other" }], unnamed_people: ["marcus"],
          things: { wardrobe: 2, prop: 1, set: 3 }, style: { anchors: 3, scored: 18, drifting: ["S01-04", "S02-02"], drifting_count: 2, threshold: 7 },
          checklist: [{ id: "look", label: "Look: Claymation", state: "set", hint: "" }, { id: "bible", label: "Style rules (proportions, palette, lighting, materials, animation)", state: "partial", hint: "Fill in the Style Bible below: palette and lighting matter most." },
            { id: "identity", label: "A reference picture for every person who is in a shot", state: "missing", hint: "No reference picture yet for marcus." },
            { id: "people_look", label: "Reference pictures drawn in the film's look", state: "partial", hint: "Not made in this look: Amara." }, { id: "model", label: "One picture model", state: "set", hint: "" },
            { id: "anchors", label: "Anchor frames that show the look", state: "set", hint: "" }, { id: "drift", label: "Keyframes measured against the look", state: "partial", hint: "2 keyframe(s) score under 7." }] };
        if (a.action === "art_options") return { modes: [{ id: "live", name: "Live action or other" }, { id: "anime", name: "Anime" }, { id: "cartoon", name: "2D Cartoon" }, { id: "3d", name: "Stylized 3D" }],
          looks: { anime: [{ n: 0, name: "Classic Cel", words: "Clean contours" }, { n: 1, name: "Cinematic", words: "Delicate rim light" }], cartoon: [{ n: 0, name: "Rubber Hose", words: "flexible curved limbs" }], "3d": [{ n: 0, name: "Stylized 3D", words: "Soft rounded forms" }] } };
        if (a.action === "feel_options") return { levels: ["Off", "Light", "Clear", "Strong"], controls: [{ id: "squash", name: "Squash and stretch", words: [] }, { id: "anticipation", name: "Anticipation", words: [] }, { id: "overshoot", name: "Overshoot and settle", words: [] }, { id: "smear", name: "Smear frames", words: [] }, { id: "comic_pause", name: "Held poses on the beat", words: [] }, { id: "face", name: "Face deformation", words: [] }],
          personalities: { Snappy: { cadence: 2, squash: 1, anticipation: 2, overshoot: 1, smear: 2, comic_pause: 0, face: 1 }, Bouncy: { cadence: 2, squash: 3, anticipation: 2, overshoot: 3, smear: 1, comic_pause: 1, face: 2 } },
          cadences: { "1": "on ones (smooth, every frame drawn)", "2": "on twos (a new drawing every second frame, the classic look)", "3": "on threes (a stepped, limited look)" },
          cycles: [{ name: "Walk", kind: "walk", words: "" }, { name: "Strut", kind: "walk", words: "" }, { name: "Bounce", kind: "dance", words: "" }, { name: "Sway", kind: "dance", words: "" }] };
        if (a.action === "feel_get") return { feel: mockFeel, cycles: { ...mockCycles } };
        if (a.action === "feel_set") { mockFeel = (a.data as { feel: unknown }).feel as typeof mockFeel; return { feel: mockFeel, cycles: { ...mockCycles } }; }
        if (a.action === "feel_cycle") { const d = a.data as { shot: string; cycle: string }; if (d.cycle) mockCycles[d.shot] = d.cycle; else delete mockCycles[d.shot]; return { feel: mockFeel, cycles: { ...mockCycles } }; }
        if (a.action === "art_get") return { mode: "live", look: null, words: "", name: "Live action or other" };
        if (a.action === "art_set") { const d = a.data as { mode: string; look?: string }; return { mode: d.mode, look: d.look ?? null, words: "", name: d.mode, note: "", impact: { keyframes: 0, takes: 0 } }; }
        if (a.action === "set_shot") { const d = a.data as { shot: string; style: string | null }; if (d.style) mockShotLooks[d.shot] = d.style; else delete mockShotLooks[d.shot]; }
        return { style: { id: "auto", name: "Auto", prompt: "" }, styles: [{ id: "auto", name: "Auto", group: "", description: "" }, { id: "claymation", name: "Claymation", group: "", description: "" }, { id: "anime", name: "Anime", group: "", description: "" }],
          bible: {}, scenes: [], shots: { ...mockShotLooks }, precedence: [], line: "", impact: { style: "auto", keyframes: 0, takes: 0, shots: [] } };
      }
      case "grading": {
        if (a.action === "preview") return { before: "mock", after: "mock" };
        return { revision: 1, grades: { film: {}, scenes: {}, shots: {} },
          luts: [{ id: "0123456789abcdef", name: "Soft film print", kind: "creative", space_in: "rec709", space_out: "rec709", dims: 3, size: 17, favorite: true }],
          presets: [], ranges: { exposure: [-3, 3, 0], brightness: [-1, 1, 0], contrast: [-1, 1, 0], highlights: [-1, 1, 0], shadows: [-1, 1, 0], whites: [-1, 1, 0], blacks: [-1, 1, 0], saturation: [-1, 1, 0], vibrance: [-1, 1, 0], hue: [-180, 180, 0],
            temperature: [-1, 1, 0], tint: [-1, 1, 0], gamma: [-1, 1, 0], lift: [-1, 1, 0], gain: [-1, 1, 0] },
          swing: {}, history: [], can_undo: false, can_redo: false, spaces: ["rec709", "srgb", "log", "hdr_pq", "hdr_hlg", "dci_p3", "other"], picture_space: "rec709",
          shots: [{ id: "S01-01", scene: 1, heading: "THE CITY" }, { id: "S01-02", scene: 1, heading: "THE CITY" }] };
      }
      case "director_chat": {
        if (a.action === "history") return { messages: [] };
        if (a.action === "clear") return { messages: [] };
        if (a.action === "who") return { provider: "openai", name: "OpenAI", local: false, model: "" };
        const m = String((a.data as { message?: string }).message ?? "");
        if (/coogler/i.test(m)) return { reply: "I've proposed directing it in Ryan Coogler's manner: warm, close and community-minded. Apply it when you are ready; your look won't change.", mode: "propose", proposals: ["p1"],
          steps: [{ tool: "list_director_styles", status: "done" }, { tool: "set_director_style", args: { id: "coogler" }, status: "proposed", proposal: "p1" }] };
        return { reply: "Your film has 28 shots. Every shot has a keyframe; none has a video yet. I'd make the videos next, and I can ask for that with its price.", mode: "propose", proposals: [], steps: [{ tool: "project_summary", status: "done" }] };
      }
      case "director_style": {
        if (a.action === "set") { const d = a.data as { id?: string }; mockStyle = d.id ?? "custom"; }
        if (a.action === "clear") mockStyle = null;
        return fetch(new URL("../analysis/pulseframe_analysis/director_styles.json", import.meta.url).href).then((r) => r.json()).then((j) => {
          const cur = j.styles.find((s: { id: string }) => s.id === mockStyle);
          return { style: cur ? { ...cur, shot_seconds: cur.pace.shot_seconds, cutting: cur.pace.cutting } : null, treatment: "", look_note: "",
            styles: j.styles.map((s: { id: string; name: string; tagline: string; region?: string; look: string | null }) => ({ id: s.id, name: s.name, tagline: s.tagline, region: s.region, look: s.look })) };
        });
      }
      case "watch_film": {
        if (a.action === "plan") { const st = Number(a.data?.start ?? 0), en = Number(a.data?.end ?? 60); return { recipient: "Google Gemini", model: "gemini-2.5-flash", start: st, end: en, seconds: en - st, usd: 0.01, code: "demo", total: 120, max_seconds: 120, sends: "A small preview of this part of the film (640 by 360) with its sound. No file names, no project files and no keys.", keeps: "Nothing is stored for you on Google's side by this app. The clip is deleted from this computer when it is done.", changes: "Nothing in your film. It only writes notes." }; }
        if (a.action === "clear") { mockWatched = false; return { summary: "", findings: [], at: null }; }
        if (a.action === "last" && !mockWatched) return { summary: "", findings: [], at: null };
        mockWatched = true;
        return { summary: "A short, lively clip. The singer's hand looks off for a moment and the cut at 0:12 lands a beat late.", at: "2026-12-06 12:00", findings: [
          { id: "w1", start: 8, end: 10, level: "fix", kind: "picture", kind_label: "Picture", title: "The singer's hand has too many fingers", detail: "For about two seconds the hand on the microphone shows six fingers.", shots: ["S01-02"] },
          { id: "w2", start: 12, end: 12.5, level: "look", kind: "cut", kind_label: "Cut", title: "The cut lands a beat late", detail: "The picture changes just after the drum hit.", shots: ["S01-03"] },
          { id: "w3", start: 20, end: 24, level: "note", kind: "story", kind_label: "Story", title: "The chorus reads clearly", detail: "The change of place makes the song's turn easy to follow.", shots: ["S01-04"] }] };
      }
      case "lookcheck": return { look: { id: "claymation", name: "Claymation", family: "stylised" }, strength: "standard", counts: { match: 0, other: 0, unrecorded: 0, yours: 2 },
        items: [{ id: "c_sege", name: "Sege", kind: "character", picture: "assets/refs/character_sege.png", state: "yours" }], flagged_shots: ["S01-04"], redraw: ["c_sege"], lead: "c_sege",
        advice: "2 of your reference pictures were not made in the Claymation look (they are yours, or were made before looks were recorded). If they look unlike Claymation, redraw them: a picture is followed before the words. The director's review flagged the look in 1 take." };
      case "list_styles": return fetch(new URL("../analysis/pulseframe_analysis/styles.json", import.meta.url).href).then((r) => r.json()).then((j) => j.styles);
      case "set_look": return null;
      case "app_ready": return null;
      case "engine_status": return { ready: true, dev: true, gpu: true };
      case "launch_path": return null;
      case "set_project_settings": return null;
      case "import_reference": return { ref: "project:assets/refs/sege-closeup.png", kind: "image", name: "sege-closeup.png", path: "" };
      case "save_project": return { saved: Date.now() / 1000 };
      case "render_estimate": {
        const m = (args as { model?: string } | undefined)?.model ?? "";
        const one = (args as { shots?: string[] } | undefined)?.shots?.length === 1;
        if (one && (m === preview.manifest.model || m === "bytedance/seedance-2.0/reference-to-video")) { const usd = m === preview.manifest.model ? 0.62 : 0.91; return { provider: "fal", model: m, shots: 1, usd, usd_known: usd, unknown: 0, basis: "4 s of video" }; }
        if (m === "kling") return { provider: "fal", model: m, shots: 1, usd: 0.56, usd_known: 0.56, unknown: 0, basis: "4 s (the shortest this model makes) × $0.14/s" };
        if (m.includes("seedance")) return { provider: "kie", model: m, shots: 1, usd: null, usd_known: 0, unknown: 1, kie_credits_est: 99, kie_usd_est: 0.49, basis: "≈99 credits per shot (what seedance-2 cost before)" };
        if (one) return { provider: "fal", model: m, shots: 1, usd: 0.62, usd_known: 0.62, unknown: 0, basis: "4 s of video" };     // one shot never costs what the whole film does
      }
      // falls through to the project-wide estimate
      return { provider: "fal", model: preview.manifest.model, shots: 68, usd: 108.12, usd_known: 108.12, unknown: 0, basis: "≈113k tokens × $0.014/1,000 tokens" };
      case "export_project": return new Promise((r) => setTimeout(() => r({ loudness: { lufs: -14.6, range_lu: 6.2, true_peak_db: -1.3 }, path: "C:\Users\you\Documents\PULSEFRAME\Exit Plan.pulseframe\exports\Exit Plan - Cinema (draft).mp4", preset: "Cinema 2.39:1", width: 1920, height: 804, fps: 24, duration: 191.44, shots: 70, rendered: 2, draft: true }), 800));
      case "plugin:event|listen": return 1;
      case "refgen": if (a.action === "pack") { const id = (a.data as { id: string }).id;
          const panels = (sheet: string, names: string[]) => names.map((label, n) => ({ id: `pack_${sheet}.${n}__${id}`, key: String(n), label, status: "not_started", file: null, outdated: false, inferred: [], job: null }));
          return { name: "Sege", master: null, stale: false, pictures: ["assets/kf.png"], shared: {}, combined: false,
            shows: [{ id: "face", label: "The face clearly", unseen: "facial features" }, { id: "full_body", label: "The whole body, head to feet", unseen: "legs and footwear" }, { id: "side", label: "The side (profile)", unseen: "the profile" }, { id: "back", label: "The back", unseen: "the back of the hair and clothing" }],
            sheets: ([["turnaround", "Turnaround", ["Front", "Three-quarter front", "Side", "Three-quarter rear", "Back"]],
              ["expressions", "Expressions", ["Neutral", "Joy", "Curiosity", "Surprise", "Sadness", "Anger", "Concern", "Determination"]],
              ["poses", "Poses", ["Relaxed stance", "Walk", "Welcoming gesture", "Seated listening", "Surprised recoil", "Confident stance"]],
              ["vocal", "Vocal performance", ["Rest", "M, B, P", "AH", "EE", "OO", "OH", "F, V", "Singing"]],
              ["detail", "Details", ["Face close-up", "Hair from behind", "Hands", "Outfit and fabric", "Footwear", "Accessories"]]] as [string, string, string[]][])
              .map(([sheet, title, names]) => ({ id: sheet, title, contact_sheet: null, panels: panels(sheet, names) })) }; }
        return null;
      case "timeline": return { tracks: [{ id: "T1", name: "Main", role: "main", order: 0 }, { id: "T2", name: "B-roll", role: "broll", order: 1, visible: true, audio: { mute: true } }], can_undo: false, revision: 1,
        sources: [{ id: "B01-01", name: "Rain on a window", seconds: 4, used: true }],
        clips: [{ id: "C0001", track: "T2", source: "B01-01", at_s: 12, seconds: 4, name_of_source: "Rain on a window", take: "none", source_missing: false, opacity: 1, scale: 1, fade_in: 0, fade_out: 0 }] };
      case "autonomy": return { enabled: false, who: null, expires: null, daily_cap_usd: 0, max_batches: 0, batches_made: 0, spent_today_usd: 0, ended: null, now_allowed: { ok: false, why: "Autonomous work is off." }, can_authorize: { ok: false, why: "The first batch must be approved by a person on the price sheet before anything can run by itself." }, kinds: ["image"], max_hours: 12, default_hours: 4 };
      case "production_run": return { run: null, money: { charged_usd: 0, committed_usd: 0, held_usd: 0, room_usd: 0 }, agreement_binding: false };
      default: return null;
    }
  });
  (window as unknown as { __PF_MOCK__: boolean }).__PF_MOCK__ = true;
}
