/**
 * The screenshot harness: renders one real screen of the app with made-up data, so the guide's pictures (docs/img) can be regenerated and so a layout can be looked at without the desktop shell.
 *
 *   npm run dev                                  (the preview on http://localhost:1420)
 *   node scripts/docshots-edge.mjs               (every scene)   or   node scripts/docshots-edge.mjs review kt   (just those)
 *   http://localhost:1420/docshots.html?scene=review   (look at one in a browser)
 *
 * Nothing here ships in the app: only index.html is built. The pictures are placeholders made by make_samples.py; the direction and look texts are the app's own.
 * A scene can be told what to do once it is up: &click=<button text> presses a button, &drag=x0,y0,x1,y1 drags a box on the Fix a hand picture (fractions of the picture).
 */
import { createRoot } from "react-dom/client";
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import type { ReactNode } from "react";
import { RenderQueueSheet } from "../RenderQueue";
import { AgentSheet } from "../AgentSheet";
import { ExportSheet } from "../Export";
import { FramesDuo } from "../Frames";
import { CheckupSheet } from "../Checkup";
import { WatchFilmSheet } from "../WatchFilm";
import { DanceStudio } from "../DanceStudio";
import { VoicesSheet } from "../Voices";
import { NewModelsSheet } from "../NewModels";
import { IntegritySheet } from "../Integrity";
import { DirectionSheet } from "../Direction";
import { PerformanceDirectorSheet } from "../PerformanceDirector";
import { ShotSummary } from "../ShotSummary";
import { PresetLibrarySheet } from "../PresetLibrary";
import { ColourStudioSheet } from "../ColourStudio";
import { EditCutsSheet } from "../EditCuts";
import { MotionSheet } from "../MotionPresets";
import { MakeMyFilmSheet } from "../MakeMyFilm";
import { StyleBibleSheet } from "../StyleBible";
import { InstrumentsSheet } from "../Instruments";
import { AdvisorSheet } from "../Advisor";
import { RenderPanel } from "../Render";
import { ReviewSheet } from "../Review";
import { KeyframeTools } from "../KeyframeTools";
import { DirectorStyleSheet } from "../DirectorStyle";
import { EditPassSheet } from "../EditPassSheet";
import { AssistantPanel } from "../AssistantPanel";
import { HandFix } from "../HandFix";
import { RoutingSheet } from "../Routing";
import { SelectReview } from "../SelectReview";
import { LookCheck } from "../LookCheck";
import { TestShotSheet } from "../OneShotTest";
import { DirectionLibrarySheet } from "../DirectionLibrary";
import { CreativeDirections } from "../Directions";
import { LookPicker } from "../Looks";
import { LightingSheet } from "../Lighting";
import { CleanupSheet } from "../Cleanup";
import { ModelChoice } from "../ModelChoice";
import { ComposeTab } from "../Compose";
import { TakeCompare } from "../Compare";
import { LayersPanel } from "../Layers";
import { LayerLanes } from "../LayerLanes";
import { ColourMatchSheet } from "../ColourMatch";
import { SupervisorSheet } from "../Supervisor";
import { PerformanceSheet } from "../Performance";
import { LibrarySheet } from "../Board";
import { BrollSheet } from "../BrollSheet";
import { ProductionSheet } from "../ProductionSheet";
import type { Job, LoadedProject, Shot } from "../api";
import directions from "./directions.json";
import styles from "../../analysis/pulseframe_analysis/styles.json";
import "../styles.css";
import "../wizard.css";
import "../motion.css";
import "../acting.css";
import "../sound.css";
import "../focus.css";
import "../polish.css";
import "../takewindow.css";
import "../corners.css";

import { AssetStudio } from "../AssetStudio";
import { createProfile, describe } from "../proportions/proportions";

const DIR = "/src/docshots/img";
(window as unknown as { __PF_MOCK__: boolean }).__PF_MOCK__ = true;
const q = new URLSearchParams(location.search);
const scene = q.get("scene") ?? "review";
const now = Math.floor(Date.now() / 1000);

// ---------------------------------------------------------------- made-up data
const ids = ["S01-01", "S01-02", "S01-03", "S01-04", "S01-05", "S01-06", "S02-01", "S02-02"];
const shots: Shot[] = ids.map((id, i) => ({ id, scene: id.startsWith("S01") ? 1 : 2, number: i + 1, start: i * 6.5, end: i * 6.5 + 6, beats: ["Sege looks at the sea."], source_shots: [], performers: ["Sege"], framing: ["Close-up", "Wide", "Medium", "Over the shoulder"][i % 4], state: "ready", renderer: "x" }));
const still = (n: number) => `s${(n % 6) + 1}.png`;
const issue = (kind: string, severity: "minor" | "major", detail: string) => ({ kind, severity, detail, fix: "" });
const mk = (id: string, shot: string, created: number, over: Record<string, unknown> = {}): Job => ({ id, shot_id: shot, plan: "production", provider: "kie", model: "bytedance/seedance-2", state: "ready", kind: "video", output: `v${(created % 3) + 1}.mp4`, created, updated: created, overrides: {}, cost: 50, cost_unit: "credits", ...over } as unknown as Job);
const reviewJobs: Job[] = [
  mk("a1", "S01-03", 100, { review: { reviewed: true, status: "good", summary: "Looks good.", issues: [] } }),
  mk("a2", "S01-03", 200, { review: { reviewed: true, status: "needs_attention", coverage: { technical: "passed", visual: "findings", performance: "not_run" }, summary: "The mood is strong, but the shot is framed as a full facial close-up instead of the specified ear-cheek-jaw detail.", issues: [{ ...issue("framing", "major", "The frames show Sege's full face and eyes, with a lot of bedroom background, rather than a tight close-up on his ear, cheek, beard, and jaw."), at_s: 1.2, constraint: "a tight close-up on his ear and jaw", sure: "high" }, issue("wardrobe", "minor", "Sege's green outer shirt collar is prominent, while the shot calls for the white undershirt collar visible against his neck."), issue("anatomy", "major", "The held hands are fused into one mass; the fingers can't be told apart.")] } }),
  mk("b1", "S02-02", 100, { review: { reviewed: true, status: "good", summary: "Looks good.", issues: [] } }),
  mk("b2", "S02-02", 200, { review: { reviewed: true, status: "needs_attention", summary: "The emotional beat is present, but the shot is too wide and the scar is not clearly revealed.", issues: [issue("framing", "major", "This is a medium view of Sege from the waist up, not the requested static close-up on his hand, open shirt edge, and scar."), issue("wardrobe", "minor", "The white undershirt covers most of Sege's chest, so the open linen shirt does not clearly reveal the faint scar.")] } }),
  mk("c1", "S01-01", 100, { review: { reviewed: true, status: "needs_attention", summary: "Sege's hands look wrong in this take.", issues: [issue("anatomy", "major", "Fingers on the left hand are fused.")] } }),
  mk("d1", "S01-02", 100, { review: { reviewed: true, status: "minor", summary: "Slightly dark but usable.", issues: [issue("look", "minor", "The light is a little darker than the look asks for.")] } }),
  mk("e1", "S01-04", 100, { review: { reviewed: true, status: "good", summary: "Looks good.", issues: [] } }),
  mk("f1", "S02-01", 100, { review: { reviewed: true, status: "minor", summary: "Good, with a small continuity slip.", issues: [issue("wardrobe", "minor", "The jacket is slightly lighter than in the previous shot.")] } }),
];
const queueJobs: Job[] = [
  mk("q1", "S01-01", 1, { created: now - 200, updated: now - 5, state: "submitted", output: null, submitted: now - 90, progress: 0.4 }), mk("q2", "S01-02", 2, { created: now - 150, updated: now - 150, state: "queued", output: null }),
  mk("q3", "S01-03", 3, { created: now - 400, updated: now - 120, state: "failed", output: null, error: "The provider had an internal error. Nothing was sent or charged. Provider said: 500 Internal Server Error", error_kind: "service", estimate_usd: 0.9 }),
  mk("q4", "S02-01", 4, { created: now - 500, updated: now - 60 }),
];
const lightShots = ids.flatMap((id, i) => {
  const rows = [["Calm", "Golden hour", 5600, 1], ["Calm", "Golden hour", 5600, 1], ["Tension", "Single hard key", 5600, 2], ["Tension", "Single hard key", 5600, 2], ["Tension", "Single hard key", 5600, 2], ["Hope", "Golden hour", 4500, 1], ["Joy", "Golden hour", 4800, 1], ["Nostalgia", "Golden hour", 3400, 2]] as const;
  const [label, name, kelvin, level] = rows[i];
  return [{ shot: id, scene: id.startsWith("S01") ? 1 : 2, start: i * 2.2, end: i * 2.2 + 2, section: "verse", mood: label.toLowerCase(), label, valence: 0, arousal: 0, intensity: 0.4, user_set: false, held: i === 1,
    why: `${label} (read from the feeling and words of the shot; the song is quiet here) → ${name.toLowerCase()}, neutral, gentle contrast.`,
    design: { label: name, kelvin, level, wording: `${name.toLowerCase()} sunlight, warm low rays and long shadows; neutral colour (about ${kelvin} K); key large and soft from a window; gentle contrast; colour accents: pale neutral` } }];
});
const lightingPlan = { count: lightShots.length, user_set: 0, shots: lightShots, scenes: [{ scene: 1, heading: "INT. SEGE'S BEDROOM - BEFORE DAWN", from: "Calm", to: "Hope", arc: "Calm → Tension → Hope", terms: [] }, { scene: 2, heading: "INT. SEGE'S KITCHEN / CHILDHOOD HOME - MORNING", from: "Joy", to: "Nostalgia", arc: "Joy → Calm → Nostalgia", terms: [] }] };
const cleanupItems = Array.from({ length: 12 }, (_, i) => ({ path: `v${(i % 3) + 1}.mp4`, name: `take-${i}.mp4`, kind: "video" as const, size: (3 + (i % 5)) * 1.2e6, shot: ids[i % ids.length], model: ["image-to-video", "seedance-2-mini", "video-to-video-lipsync", "3-0-video"][i % 4], created: now - 5000, cost: null, cost_unit: null, what: "older take" }));
const cleanupScan = { items: cleanupItems, bytes: 4.2e7, kept: 31, rendering: 0, trash: { batches: 1, files: 4, bytes: 9e6 } };
const row = (label: string, provider: string, model: string, price: number | null, verified: boolean, extra: Record<string, unknown> = {}) => ({ label, provider, model, price_usd: price, verified, strength: "Keeps people looking like themselves from your reference pictures, at a low price.", consider: "For a whole project on a budget, and when the same characters appear in many shots.", watch: "Check hands and faces on important shots.", ...extra });
const project: LoadedProject = { dir: DIR, project: { title: "Exit Plan", state: "ready", song: "song.wav" }, song_path: null, song_map: null, production: null, directed: null, jobs: [],
  concepts: { concepts: [
    { title: "The Long Way Home", premise: "A son walks the streets of his childhood at dawn, remembering the people who raised him, until the song's last chorus brings him to his mother's door.", mood: "Tender, nostalgic", performance_approach: "Performance woven into memory: he sings to no one, then to everyone.", cinematic_style: "Handheld, warm, shallow focus; long takes that drift with him.", palette: ["faded amber", "dusty blue", "cream", "deep green"], environment: "Lagos streets at dawn, a market, a kitchen with the radio on.", wardrobe: "A worn linen shirt, white undershirt, a bracelet.", movement: "Slow walking, small gestures, a held hand.", narrative_level: "narrative", hero_frame: "Sege in the doorway, morning light on his face, a woman's hand reaching for his.", suggested_look: "painterly" },
    { title: "One Room, One Night", premise: "The whole song in a single bedroom lit by the city outside: a man who cannot sleep, a partner who can, and the distance between them.", mood: "Intimate, restless", performance_approach: "Close, quiet, mostly on his face.", cinematic_style: "Static frames, hard single-source light, slow push-ins.", palette: ["night blue", "tungsten amber", "charcoal"], environment: "A bedroom above a city, rain on the window.", wardrobe: "A white tee, bare feet.", movement: "Barely any: breathing, turning, a hand on a sheet.", narrative_level: "hybrid", hero_frame: "His eye, open in the dark, the skyline reflected in it.", suggested_look: "cinematic" },
    { title: "Carnival of Small Things", premise: "The song as a parade: everyday objects and neighbours dancing through the neighbourhood, with Sege leading it, part conductor and part passenger.", mood: "Joyful, bright", performance_approach: "Big, rhythmic, ensemble.", cinematic_style: "Wide, symmetrical, saturated, whip pans on the beat.", palette: ["marigold", "hot pink", "turquoise", "primary accents"], environment: "A neighbourhood in festival, rooftops, a street market.", wardrobe: "Bright layered clothes, fabric prints.", movement: "Dancing, walking in step, throwing colour.", narrative_level: "performance", hero_frame: "Sege on a rooftop, the whole street below in colour, arms wide.", suggested_look: "vivid" },
  ] } };

const layer = (id: string, kind: string, text: string, start: number | null, end: number | null, over: Record<string, unknown> = {}) => ({ id, kind, text, source: "own", start, end, x: 0.5, y: 0.5, size: 0.08, width: 0.6, color: "#ffffff", fade: 0.3, enabled: true, placed: start !== null, reason: "", explicit: true, explicit_end: true, ...over });
const layerList = [layer("l1", "text", "Exit Plan", 2, 7), layer("l2", "icon", "Heart", 4, 9, { icon: "heart" }), layer("l3", "fill", "Warm tint", 0, 30, { color: "#e8b45c", opacity: 0.18 }), layer("l4", "text", "Lagos, 2019", 12, 16)];
const colourState = { enabled: true, strength: 0.7, reference: null, analysed: 12, adjusted: 2, rows: ids.map((id, i) => ({ shot: id, distance: i === 2 ? 0.34 : i === 5 ? 0.22 : 0.05 + (i % 3) * 0.02, bright: i === 2 ? 0.3 : -0.2, adjusted: i === 2 || i === 5, is_reference: false })),
  cast: { du: -21, dv: 9, amount: 0.103, name: "yellow" }, cast_found: true, neutralise: true, denoise: "off" };

const stalledJobs: Job[] = ["S01-03", "S02-07", "S06-02", "S08-05", "S01-08", "S02-03"].map((s, i) => mk("w" + i, s, i, { state: "queued", output: null, model: i % 2 ? "bytedance/seedance-2-mini" : "minimax-h3/image-to-video", created: now - 900 + i * 20, updated: now - 900 + i * 20, attempts: 0 }));

// ---------------------------------------------------------------- the made-up backend
mockWindows("main");
mockIPC((cmd, a) => {
  const x = (a ?? {}) as { action?: string; data?: Record<string, unknown> };
  const seen = ((window as unknown as { __ipc?: Record<string, number> }).__ipc ??= {});      // how often each engine call was made, for the loop check (scripts/check-no-loop.mjs)
  seen[cmd] = (seen[cmd] ?? 0) + 1;
  if (scene === "asset-generation" && cmd === "render_catalog") return [{ provider: "kie", model: "google/nano-banana-edit", title: "Example image editor", category: "image-to-image", sees: true, rec: 1 }];
  switch (cmd) {
    case "render_preview": {   // a NEW object every time, as the real engine's answer is; counted, so a loop of readings shows up (window.__previewCalls)
      (window as unknown as { __previewCalls: number }).__previewCalls = ((window as unknown as { __previewCalls?: number }).__previewCalls ?? 0) + 1;
      return { manifest: { provider: "kie", model: "bytedance/seedance-2-mini", title: "Seedance 2 Mini", category: "video", ref_syntax: null, roles: { resolution: "resolution" }, inputs: [{ name: "resolution", type: "string", enum: ["480p", "720p", "1080p"] }] },
        payload: { resolution: "720p" }, references: [], inputs: [], dropped_references: [], prompt_blocks: [] };
    }
    case "timeline": return { tracks: [{ id: "T1", name: "Main", role: "main", order: 0, visible: true, locked: false }, { id: "T2", name: "Rain and glass", role: "broll", order: 1, visible: true, locked: false, audio: { mute: true } },
        { id: "T3", name: "Overlay", role: "broll", order: 2, visible: true, locked: false, solo: false, audio: { mute: false } }], can_undo: true, revision: 7,
      sources: [{ id: "B01-01", name: "Rain on a window", seconds: 4, used: true, file: "s1.png" }, { id: "B02-01", name: "A moth at a streetlight", seconds: 3, used: true, file: "s1g.png" }, { id: "B03-01", name: "Empty platform at dawn", seconds: 5, used: false, file: "s2.png" }],
      clips: [{ id: "C0001", track: "T2", source: "B01-01", at_s: 22, seconds: 4, name_of_source: "Rain on a window", take: "ready", source_missing: false, opacity: 1, scale: 1, fade_in: 6, fade_out: 6 },
        { id: "C0002", track: "T3", source: "B02-01", at_s: 25.5, seconds: 3, name_of_source: "A moth at a streetlight", take: "none", source_missing: false, opacity: 0.7, scale: 0.6, fade_in: 0, fade_out: 12 }] };
    case "autonomy": {
      const on = location.search.includes("scene=productionauto");
      return { enabled: on, who: "filmmaker", expires: Math.floor(Date.now() / 1000) + 5400, daily_cap_usd: 5, max_batches: 3, batches_made: on ? 1 : 0, spent_today_usd: on ? 1.5 : 0, ended: null,
        now_allowed: { ok: on, why: "" }, can_authorize: { ok: true, why: "" }, kinds: ["image"], max_hours: 12, default_hours: 4 };
    }
    case "production_run": return { run: "a1b2c3d4", status: "active", counts: { awaiting_approval: 2, queued: 1, done: 1, escalated: 1 }, agreement_binding: true,
      money: { charged_usd: 6.4, committed_usd: 9.1, held_usd: 2.5, room_usd: 8.4 }, stale: [], needs_a_person: ["B04-01: retry limit reached"],
      waiting_batch: { n: 2, usd: 2.5, shots: ["B02-01", "B03-01"], provider: "fal", kind: "video", first: false },
      steps: [{ id: "P001", shot: "B01-01", kind: "video", provider: "fal", est_usd: 1, state: "done", attempts: 1 }, { id: "P002", shot: "B02-01", kind: "video", provider: "fal", est_usd: 1, state: "awaiting_approval", attempts: 0 },
        { id: "P003", shot: "B03-01", kind: "video", provider: "fal", est_usd: 1, state: "awaiting_approval", attempts: 0 }, { id: "P004", shot: "B04-01", kind: "video", provider: "fal", est_usd: 1, state: "escalated", attempts: 2 },
        { id: "P005", shot: "B05-01", kind: "video", provider: "fal", est_usd: 1, state: "queued", attempts: 1 }], log: [] };
    case "render_catalog": return [["Kling 3.0", "kling-3.0/video", 1], ["Kling V3 Turbo Image to Video", "kling/v3-turbo-image-to-video", 2], ["Kling 3.0 Omni Image To Video", "kling-3.0/omni", 3], ["seedance-2", "bytedance/seedance-2", 4],
      ["Bytedance Seedance 2.5", "bytedance/seedance-2-5", 5], ["MiniMax H3 Image-to-Video", "minimax-h3/image-to-video", 6], ["Wan 3.0 - Video", "alibaba/wan-3.0/image-to-video", 7], ["Bytedance Seedance 2.0 Mini", "bytedance/seedance-2-mini", null], ["HappyHorse-1-1 image-to-video", "happyhorse/image-to-video", 8]]
      .map(([title, model, rec]) => ({ provider: "kie", model, title, category: "video", rec }));
    case "advisor": {
      const m = (label: string, tier: string, usd: number) => ({ label, provider: "kie", model: label, tier, verified: true, key: true, price_usd: usd, price_basis: "charged" });
      const plan = (label: string, total: number, model: ReturnType<typeof m>, over = false) => ({ label, video_usd: total * 0.8, keyframe_usd: total * 0.05, retries_usd: total * 0.15, total_usd: total, per_scene: { "1": total / 2, "2": total / 2 },
        image_model: { label: "Nano Banana", provider: "kie", model: "nb", price_usd: 0.02, price_basis: "charged" }, models_used: { [model.label]: 9 }, unmet: [], reused: 19, keys_missing: [], notes: [], over_budget: over,
        shots: [{ shot: "S02-03", scene: 2, kinds: ["sung"], model, usd: 1, reused: false, unmet: [], why: "sung; needs follows song" }] });
      return { generated_at: "2026-10-18 09:00", budget_usd: 50, retry_rate: { economy: 0.4, standard: 0.25, premium: 0.15 }, basis: { charged: "what it cost before", listed: "published", seeded: "starting figure", assumed: "a high guess" },
        plans: { economy: plan("Economy", 3, m("Hailuo 2.3", "standard", 0.15)), balanced: plan("Balanced", 9, m("Kling", "standard", 0.51)), premium: plan("Premium", 68.7, m("Seedance 2", "premium", 4.59), true) } };
    }
    case "lookcheck": return { look: { id: "claymation", name: "Claymation", family: "stylised" }, strength: "standard", counts: { match: 0, other: 1, unrecorded: 0, yours: 1 },
      items: [{ id: "c_sege", name: "Sege", kind: "character", picture: "assets/refs/character_sege.png", state: "other" }, { id: "c_amara", name: "Amara", kind: "character", picture: "assets/refs/character_amara.png", state: "yours" }],
      flagged_shots: ["S01-04", "S02-02"], redraw: ["c_sege", "c_amara"], lead: "c_sege",
      advice: "1 of your reference pictures was made in another look. A picture is followed before the words, so shots keep coming out like it: redraw it in Claymation. The director's review flagged the look in 2 takes." };
    case "instruments": return { declared: [{ name: "saxophone" }], to_confirm: ["saxophone"], heard: ["bass", "drums"], listened: true, name_candidates: ["saxophone", "trumpet", "flute"], unnamed: [],
      skipped: [{ shot: "S06-01", why: "A quiet story scene." }], shots: [
      { shot: "S02-03", scene: 2, start: 14, end: 22.5, instrument: "bass", cue: "Show the bassist's fingers on the bass guitar strings.", reason: "The bass is clearly playing here, and nobody in the shot is shown playing it.", applied: false, source: "heard", level: 0.9,
        insert: { state: "suggested", player: "Marcus", players: ["Marcus", "Amara", "Sege"], length: 2.5, prompt: "Extreme close-up of Marcus's hands playing the bass: fingers on the bass guitar strings. Only the hands and the instrument are in the frame, no face.", frame: null } },
      { shot: "S04-01", scene: 4, start: 40, end: 46, instrument: "saxophone", cue: "Show the saxophonist playing the saxophone.", reason: "The saxophone is playing under this shot and the shot does not show it.", applied: false, source: "declared", level: 0.7,
        insert: { state: "added", player: "Amara", players: ["Marcus", "Amara", "Sege"], length: 2.5, prompt: "", frame: "S04-01c1" } }] };
    case "stylebible": if (x.action === "feel_options") return { levels: ["Off", "Light", "Clear", "Strong"], controls: [{ id: "squash", name: "Squash and stretch", words: [] }, { id: "anticipation", name: "Anticipation", words: [] }, { id: "overshoot", name: "Overshoot and settle", words: [] }, { id: "smear", name: "Smear frames", words: [] }, { id: "comic_pause", name: "Held poses on the beat", words: [] }, { id: "face", name: "Face deformation", words: [] }],
        personalities: { Snappy: { cadence: 2, squash: 1, anticipation: 2, overshoot: 1, smear: 2, comic_pause: 0, face: 1 }, Bouncy: { cadence: 2, squash: 3, anticipation: 2, overshoot: 3, smear: 1, comic_pause: 1, face: 2 } },
        cadences: { "1": "on ones (smooth, every frame drawn)", "2": "on twos (a new drawing every second frame, the classic look)", "3": "on threes (a stepped, limited look)" },
        cycles: [{ name: "Walk", kind: "walk", words: "" }, { name: "Strut", kind: "walk", words: "" }, { name: "Bounce", kind: "dance", words: "" }, { name: "Sway", kind: "dance", words: "" }] };
      if (x.action === "feel_get") return { feel: { personality: "Bouncy", cadence: 2, squash: 3, anticipation: 2, overshoot: 3, smear: 1, comic_pause: 1, face: 2 }, cycles: { "S01-04": "Strut" } };
      if (x.action === "feel_set" || x.action === "feel_cycle") return { feel: null, cycles: {} };
      if (x.action === "art_options") return { modes: [{ id: "live", name: "Live action or other" }, { id: "anime", name: "Anime" }, { id: "cartoon", name: "2D Cartoon" }, { id: "3d", name: "Stylized 3D" }], looks: { anime: [{ n: 0, name: "Classic Cel", words: "Clean contours" }], cartoon: [], "3d": [] } };
      if (x.action === "art_get") return { mode: "live", look: null, words: "", name: "Live action or other" };
      return { style: { id: "claymation", name: "Claymation", prompt: "Claymation: hand-sculpted figures with visible thumbprints, warm practical light." }, styles: [
      { id: "claymation", name: "Claymation", group: "Stop motion & handmade", description: "" }, { id: "live-action", name: "Live action", group: "Live action", description: "" }, { id: "anime", name: "Anime", group: "2D", description: "" }],
      bible: { proportions: "Big heads, small hands", palette: "Warm ochre, deep indigo", lighting: "", materials: "Thumbprints in the clay", animation: "Stepped on twos", notes: "" },
      scenes: [{ scene: 1, heading: "THE FLAT", style: null }, { scene: 6, heading: "THE MEMORY", style: "live-action" }], shots: {}, precedence: ["What you wrote or locked in the shot", "The shot's own look", "The scene's own look", "The project look and Style Bible", "Reference pictures (identity only in a stylised look)", "The model's defaults"],
      line: "", impact: { style: "claymation", keyframes: 3, takes: 1, shots: ["S01-01", "S01-02", "S02-01"] } };
    case "direction": return { project: { profile: "restrained" }, song: { bpm: 92, moods: ["tender", "dreamlike"] }, scenes: [
      { scene: 2, heading: "THE BAND", start: 12, end: 36, mode: "restrained", auto_mode: "restrained", overridden: false, dominant: "tension", secondary: "longing", motivation: "", subtext: "Sege does not look at the door.", tension: 7, vulnerability: 3, energy: 4.3, dance: false, intensity: 1, why: ["The scene is built from quiet story moments (6 of them)."] },
      { scene: 6, heading: "I NO WAN BREAK, I WAN MEND", start: 116.9, end: 142.8, mode: "restrained", auto_mode: "restrained", overridden: false, dominant: "tenderness", secondary: "tension", motivation: "He needs the boy to come to him.", subtext: "Sege does not force contact.", tension: 6, vulnerability: 8, energy: 9, dance: false, intensity: 1, why: ["The screenplay asks for restraint (hold on the embrace, slowly pushes in, no flashy)."] },
      { scene: 8, heading: "LEARNING TO STAY", start: 170.8, end: 196.7, mode: "expressive", auto_mode: "restrained", overridden: true, dominant: "hope", secondary: "fear", motivation: "", subtext: "", tension: 4, vulnerability: 5, energy: 9, dance: null, intensity: 6, why: ["You chose expressive movement for this scene.", "The scene is built from quiet story moments (3 of them)."] }] };
    case "integrity": return x.action === "table" ? { with_issues: 3, intended_s: 196.4, shots: [
      { shot: "S06-02", scene: "Childhood Home", intended_s: 12.96, take_s: 14.04, used_s: 12.96, left_out_s: 1.08, held_s: 0, model: "bytedance/seedance-2-mini", actions: 13, issues: [{ kind: "crowded", text: "13 actions in 13.0 s is about 1.0 s for each: a generated clip cannot show them all." }, { kind: "later", text: "The picture prompt describes only the last moment, so the video starts from there and the first actions never happen." }] },
      { shot: "S01-01", scene: "City", intended_s: 11.04, take_s: 10.04, used_s: 10.04, left_out_s: 0, held_s: 1.0, model: "kling-2.6/image-to-video", actions: 6, issues: [{ kind: "held", text: "The take is 1.0 s short of the shot, so its last picture is held." }] },
      { shot: "S04-01", scene: "Apartment", intended_s: 6.5, take_s: null, used_s: null, left_out_s: null, held_s: null, model: null, actions: 6, issues: [{ kind: "no_take", text: "No take yet: the film shows a storyboard card." }] },
      { shot: "S08-03", scene: "Club", intended_s: 8.9, take_s: 9.04, used_s: 8.9, left_out_s: 0.12, held_s: 0, model: "bytedance/seedance-2-mini", actions: 2, issues: [] }] }
      : x.action === "coverage" ? { flagged: 1, shots: [{ shot: "S06-02", scene: 6, actions: 13, seconds: 13.0, per_action: 1.0, repairs: ["start_end", "split"], issues: [{ kind: "crowded", text: "13 actions in 13.0 s is about 1.0 s for each." }] }] } : { into: ["S06-02", "S06-02s2", "S06-02s3"] };
    case "guide": return x.action === "tip" ? { tip: { id: "dance", open: "dance", label: "Open Dance Studio", text: "Design the dance for your chorus: free, instant, and it goes into every dance shot's prompt." } }
      : x.action === "finish" ? { shots: 62, keyframes: 8, modes: { cheapest: { usd: 9.4, free: false, approx: false, label: "Hailuo", reason: "" }, balanced: { usd: 21.7, free: false, approx: false, label: "Kling", reason: "" },
        premium: { usd: 64.2, free: false, approx: false, label: "Seedance 2", reason: "" }, hybrid: { usd: 0.4, free: false, approx: false, label: "ComfyUI", reason: "" }, local: { usd: 0, free: true, approx: false, label: "ComfyUI", reason: "" } } }
      : { ok: true, steps: [{ step: "Listen to the voices", ok: true, note: "Listened to 38 lines. Suggestions are in Voices; nothing was changed." }, { step: "Design the dance", ok: true, note: "Designed 24 shots with 14 moves; Shaku Shaku is the chorus move." }, { step: "Check the video", ok: true, note: "1 to fix, 3 worth a look, 3 for your information." }] };
    case "discover": return { new: 3, newer: 1, cheap: 4, checked: 1760000000, cheap_usd: 0.4, notes: [],
      local: { reachable: true, installed: [{ file: "wan2.2_ti2v_5B_fp16.safetensors", family: "Wan", ready: true }, { file: "ltx-video-2b-v0.9.5.safetensors", family: "LTX", ready: false }],
        advice: "These are installed in your ComfyUI. The ones marked ready already work in PULSEFRAME: video renders free on this computer. For the others, add a workflow for them under Settings, ComfyUI." },
      cloud: [{ provider: "kie", model: "wan/3-5-video", title: "Wan 3.5 Image to Video", family: "wan", label: "Wan", new: true, known: false, price_usd: 0.31, cheap: true },
        { provider: "fal", model: "fal-ai/ltx-2.5/image-to-video", title: "LTX 2.5 Image to Video", family: "ltx", label: "LTX", new: true, known: false, price_usd: null, cheap: false },
        { provider: "fal", model: "kling/v4.5-preview/image-to-video", title: "Kling 4.5 Preview Image to Video", family: "kling", label: "Kling", new: true, known: false, price_usd: null, cheap: false, flagship: true, newer: true },
        { provider: "kie", model: "hailuo/2-3-image-to-video-standard", title: "Hailuo 2.3 Standard", family: "hailuo", label: "Hailuo", new: false, known: true, price_usd: 0.15, cheap: true },
        { provider: "kie", model: "wan/3-0-video", title: "Wan 3.0 Video", family: "wan", label: "Wan", new: false, known: true, price_usd: 0.35, cheap: true }] };
    case "singers": if (x.action === "peaks") return { source: "voice", audio: "stems/htdemucs/song/vocals.wav", bars: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i), Array.from({ length: 40 }, (_, k) => Math.round(30 + 55 * Math.abs(Math.sin((k + i * 3) / 4.2)) * (0.6 + 0.4 * Math.sin(k / 9))))])) };
      return { cast: ["Amara", "Sege", "Ife"], modes: ["sung", "spoken", "rap", "adlib", "both"], tagged: 2, has_vocals: true, lines: [
      { index: 0, section: "Verse 1", text: "She walks alone through the quiet house", start: 12.1, end: 16.4, singers: ["Amara"], mode: "sung", guess: { mode: "sung", steady: 0.88, sure: true } },
      { index: 1, section: "Verse 1", text: "Every room remembers her name", start: 16.4, end: 20.2, singers: [], mode: "", guess: { mode: "sung", steady: 0.8, sure: true } },
      { index: 2, section: "Chorus 1", text: "Come downstairs", start: 20.2, end: 23.0, singers: ["Amara", "Sege"], mode: "both", guess: { mode: "sung", steady: 0.9, sure: true } },
      { index: 3, section: "Bridge", text: "Yes, we know!", start: 41.0, end: 43.5, singers: [], mode: "", guess: { mode: "spoken", steady: 0.42, sure: true } },
      { index: 4, section: "Bridge", text: "Mama knows best", start: 43.5, end: 46.0, singers: [], mode: "", guess: { mode: "spoken", steady: 0.66, sure: false } }] };
    case "moves": {
      const T: [string, string, string, number[], string, string, number][] = [
        ["afrobeats", "Afrobeats (Nigeria and Ghana)", "West Africa", [95, 118], "4/4 with swung, syncopated percussion", "Social dances born at parties and in videos.", 10],
        ["nigerian-traditional", "Nigerian traditional and cultural", "Nigeria", [90, 130], "Drum-led, call and response", "Rooted in community and ceremony.", 6],
        ["amapiano-sa", "Amapiano, gqom and South African street", "Southern Africa", [108, 130], "Log-drum bass and shakers", "Urban South African styles.", 8],
        ["west-africa-social", "West African social and coastal", "West Africa", [90, 125], "Highlife and palm-wine guitar", "Party and street dances.", 6],
        ["central-africa", "Central African: rumba, soukous, kuduro, kizomba", "Central Africa", [90, 140], "Rumba rhythm and sebene", "Hips lead, partners close.", 6],
        ["east-africa", "East African", "East Africa", [90, 130], "Taarab, benga and bongo flava", "Shoulders and footwork.", 2],
        ["neo-soul", "Neo-soul and R&B", "United States and beyond", [60, 100], "Slow to mid tempo, behind the beat", "Small, controlled movement reads as confidence.", 12],
        ["hip-hop", "Hip-hop and street", "United States", [80, 110], "Boom-bap and trap", "Grounded bounce and attitude.", 8],
        ["dancehall-caribbean", "Dancehall, soca and Caribbean", "Caribbean", [90, 170], "Riddim and soca", "Waist and knees lead.", 7],
        ["latin", "Latin social dances and reggaeton", "Latin America and Spain", [80, 190], "Clave-based and dembow", "Partner traditions.", 7],
        ["south-asian", "South Asian: bhangra, garba, Bollywood and classical", "South Asia", [80, 160], "Dhol and tabla", "Expressive hands and footwork.", 7],
        ["k-pop", "K-pop and idol choreography", "South Korea", [90, 150], "Sharp, synchronised group hits", "Precision and formation.", 5],
        ["jazz-contemporary", "Jazz, contemporary and ballet-based", "Worldwide", [60, 140], "Lyrical and theatrical", "Extension and line.", 6],
        ["swing-funk-disco", "Swing, funk, soul and disco", "United States", [100, 135], "Groove and four-on-the-floor", "Joyful, rhythmic.", 6],
        ["house-club", "House and club", "United States and Europe", [118, 130], "Four-on-the-floor", "Footwork on the floor.", 4],
        ["middle-east", "Middle Eastern and North African", "MENA", [80, 130], "Darbuka and oud", "Hips, hands and shimmies.", 4]];
      const tr = T.map(([id, name, region, bpm, feel, note, moves]) => ({ id, name, region, bpm, feel, note, moves }));
      const base: [string, string, string, number[], number, string, string][] = [
        ["shaku-shaku", "Shaku Shaku", "afrobeats", [95, 118], 7, "known", "Quick alternating foot shuffles and small hops with soft knees, the arms bent and swinging side to side, bouncing on every beat."],
        ["gwara-gwara", "Gwara Gwara", "amapiano-sa", [108, 128], 8, "known", "The arms swing in big alternating arcs across the body while the knees dip and the feet step and twist."],
        ["neo-shoulder-sway", "Shoulder sway", "neo-soul", [60, 100], 3, "known", "The shoulders sway slowly from side to side as the weight transfers from foot to foot."],
        ["azonto", "Azonto", "afrobeats", [100, 125], 7, "known", "Hands act out everyday things in time with the beat while the hips sway and the feet shuffle."],
        ["vosho", "Vosho", "amapiano-sa", [108, 118], 6, "draft", "A bounce with the knees while the hips circle and the hands slide from the knees to the thighs."]];
      const more: [string, string, string, number[], number, string, string][] = T.filter((t) => !base.some((b) => b[2] === t[0])).map((t) => [`${t[0]}-sample`, `${t[1].split(/[ (,:]/)[0]} groove`, t[0], t[3], 5, "known", "A steady two-step with soft knees while the arms answer the rhythm."]);
      const all = [...base, ...more, ["bata-step", "Bata step", "nigerian-traditional", [90, 120], 5, "known", "A ceremonial step kept for reference."]] as typeof base;
      const d = ((x as unknown as { data?: { query?: string; tradition?: string; restricted?: boolean } }).data) ?? {};
      const mv = all.map(([id, name, tradition, bpm, energy, confidence, motion]) => ({ id, name, tradition, bpm, energy, confidence, motion, counts: "8", start_pose: "Standing tall, feet under the shoulders", end_pose: "Weight on one foot, one hand pointing forward", note: "", tags: [], restricted: id === "bata-step", mode: "both" }))
        .filter((m) => (!d.tradition || m.tradition === d.tradition) && (d.restricted || !m.restricted) && (!d.query || `${m.name} ${m.motion}`.toLowerCase().includes(d.query.toLowerCase())));
      if (x.action === "sheet") return { path: "dance_sheet.md", file: "dance_sheet.md", shots: 62, moves: 118 };
      return x.action === "plan" ? { plan: {}, signature: { id: "shaku-shaku", name: "Shaku Shaku" }, shots: 62, end_poses: 41, moves_used: 14, seconds_per_8_count: 4.44 } : { moves: mv, traditions: tr, refs: { "shaku-shaku": [{ file: "moves_refs/shaku-shaku-1.mp4", note: "from my teacher", added: 1 }] } };
    }
    case "watch_film": return x.action === "plan" ? { recipient: "Google Gemini", model: "gemini-2.5-flash", start: 0, end: 60, seconds: 60, usd: 0.02, code: "demo", total: 148, max_seconds: 120,
      sends: "A small preview of this part of the film (640 by 360) with its sound. No file names, no project files and no keys.", keeps: "Nothing is stored for you on Google's side by this app. The clip is deleted from this computer when it is done.", changes: "Nothing in your film. It only writes notes." }
      : { summary: "A lively opening. One hand looks wrong and the first cut lands late.", at: "2026-12-06 12:00", start: 0, end: 60, findings: [
        { id: "w1", start: 8, end: 10, level: "fix", kind: "picture", kind_label: "Picture", title: "The singer's hand has six fingers", detail: "For about two seconds the hand on the microphone shows six fingers.", shots: ["S01-02"] },
        { id: "w2", start: 12, end: 13, level: "look", kind: "cut", kind_label: "Cut", title: "The cut lands a beat late", detail: "The picture changes just after the drum hit.", shots: ["S01-03"] },
        { id: "w3", start: 20, end: 24, level: "note", kind: "story", kind_label: "Story", title: "The chorus reads clearly", detail: "The change of place makes the song's turn easy to follow.", shots: ["S01-04"] }] };
    case "checkup": return { clean: false, summary: { fix: 1, look: 3, note: 3 }, ran: [{ name: "Export check", ok: true, found: 2 }, { name: "Pacing", ok: true, found: 1 }, { name: "Director's review", ok: true, found: 3 }, { name: "Supervisor", ok: true, found: 1 }],
      items: [
        { id: "supervisor", kind: "supervisor", level: "fix", title: "12 serious findings are still open in the Supervisor", detail: "These are things the Supervisor found that would show in the film.", shots: [], more: 0, open: "supervisor", label: "Open the Supervisor" },
        { id: "footage", kind: "export", level: "look", title: "104 s of footage you generated won't appear", detail: "62 shots have a take longer than the shot and the film shows only part of it. Choose which part to use: the end of a take, a second you pick, or fit by speed.", shots: ["S01-01", "S01-02", "S01-03", "S01-04", "S01-05", "S01-06"], more: 56, open: "export", label: "Choose which part to use" },
        { id: "crowded", kind: "pacing", level: "look", title: "12 shots hold more than their time can carry", detail: "A shot needs about 1.5 s for each thing in it. The worst is S08-05: 3 things in 2.5 s. Export suggests keeping the one that matters and asks for it alone in the next take.", shots: ["S02-03", "S02-05", "S05-01", "S08-05"], more: 8, open: "export", label: "Use the suggestions" },
        { id: "jump", kind: "continuity", level: "look", title: "Jump cut in 4 shots", detail: "Two shots in a row show the same framing of the same person, so the cut jumps.", shots: ["S04-03", "S07-07", "S08-04", "S09-10"], more: 0, open: "review_cut", label: "Open the Director's review" },
        { id: "approve", kind: "export", level: "note", title: "55 shots use the newest take because none was approved", detail: "That is fine if the newest is the one you want. Approve the takes you chose so a later render never replaces them.", shots: [], more: 0, open: "review", label: "Open Review" },
        { id: "climax", kind: "climax_pace", level: "note", title: "The high point (Final Chorus) is cut no faster than the rest", detail: "A climax usually cuts faster than what leads to it.", shots: ["S09-01", "S09-02", "S09-03"], more: 0, open: "review_cut" },
        { id: "identity", kind: "continuity", level: "note", title: "A character may look different in 3 shots", detail: "The wardrobe notes of the shots in a scene do not agree.", shots: ["S02-05", "S02-06", "S06-06"], more: 0, open: "review_cut" }] };
    case "edit_pass": return x.action === "styles" ? { styles: [{ id: "sleek", label: "Sleek", blurb: "Cuts on the beat. Dissolves only where the song changes section. Nothing showy." },
        { id: "kinetic", label: "Kinetic", blurb: "Cuts on the bar. A flash where the music lifts, a whip on a loud accent, a dissolve where it drops." },
        { id: "cinematic", label: "Cinematic", blurb: "Fewer, longer cuts on the bar. Slow dissolves where the music changes or is quiet. Shots end on their last frame." },
        { id: "minimal", label: "Minimal", blurb: "Fix only what is wrong: cuts that clearly miss the beat, and footage the film throws away. Adds nothing." }] }
      : { id: "abc1234567", style: "sleek", label: "Sleek", scenes: [1, 2, 3], needs: [{ kind: "busy", title: "3 shots ask more than their time can show", shots: ["S08-05", "S06-03", "S02-04"], open: "pacing" }, { kind: "continuity", title: "2 continuity warnings (a character may look different between shots)", shots: ["S02-05", "S06-06"], open: "continuity" }],
        numbers: { cuts_on_beat: { before: 38, after: 81 }, footage_left_out_s: { before: 41.2, after: 6.4 }, transition_kinds: { before: 5, after: 2 } },
        items: [{ id: "001", group: "cuts", shots: ["S01-03", "S01-04"], what: "Move the cut between S01-03 and S01-04 from 12.46 s to 12.50 s", why: "It lands on the bar (40 ms away).", before: "12.46 s", after: "12.50 s" },
          { id: "002", group: "cuts", shots: ["S03-01", "S03-02"], what: "Move the cut between S03-01 and S03-02 from 31.83 s to 32.00 s", why: "It lands on the beat (170 ms away).", before: "31.83 s", after: "32.00 s" },
          { id: "003", group: "transitions", shots: ["S05-01"], what: "S05-01: dissolve in (0.6 s)", why: "The music drops here (energy 8 to 4).", before: "cut", after: "dissolve" },
          { id: "004", group: "footage", shots: ["S08-05"], what: "S08-05: show the end of the take", why: "The last thing in the shot is its payoff, so the film shows the end of the take. 1.9 s of footage is left out now; 0.0 s after.", before: "1.9 s left out", after: "less left out" },
          { id: "005", group: "colour", shots: [], what: "Match the colour of the shots to each other", why: "AI takes of one scene differ in brightness and tint. Matching is applied only when the film is made; no take is changed.", before: "off", after: "on" }] };
    case "confirm_spend": return "docshot-token";
    case "keyframe_check": if (x.action === "faces_plan") return { people: { Sege: 5, Amara: 3 }, pictures: 8, can: true, reason: "", empty: "" };
      return { checked: 8, total: 8, ok: false, faces_compared: false, cast: { name: "yellow", amount: 0.09 }, findings: [
      { id: "cast", level: "fix", title: "The whole film leans yellow", shots: ids, fix: "neutralise", applied: false, reroll: ids, reroll_note: "neutral white balance",
        advice: "Nearly every picture has the same yellow tint, so the video will too. Neutralise it when you export (free; your pictures are not changed), or make the stills again with the clean-image wording, which asks the model for true whites." },
      { id: "noise", level: "warn", title: "Heavy grain or noise", shots: ["S01-03", "S02-01"], fix: null, applied: false, reroll: ["S01-03", "S02-01"], reroll_note: "clean and sharp, no grain",
        advice: "S01-03, S02-01 look speckled, and video models tend to make noise worse. Make these stills again asking for a clean, sharp picture." }] };
    case "render_estimate": return { provider: "kie", model: "bytedance/seedance-2-mini", shots: 1, usd: 0.4, usd_known: 0.4, unknown: 0, basis: "test" };
    case "agent_connect": return { python: "C:\\Users\\you\\AppData\\Local\\com.pulseframe.app\\engine-env\\python.exe", engine: "C:\\Users\\you\\AppData\\Local\\PULSEFRAME\\engine", project: "C:\\Users\\you\\Documents\\PULSEFRAME\\Exit Plan.pulseframe", ready: true,
      desktop_config: JSON.stringify({ mcpServers: { pulseframe: { command: "C:\\Users\\you\\AppData\\Local\\com.pulseframe.app\\engine-env\\python.exe", args: ["-m", "pulseframe_analysis.agentapi", "serve", "C:\\Users\\you\\Documents\\PULSEFRAME\\Exit Plan.pulseframe", "--actor", "agent:claude"], env: { PYTHONPATH: "C:\\Users\\you\\AppData\\Local\\PULSEFRAME\\engine" } } } }, null, 2),
      http_command: '"C:\\Users\\you\\AppData\\Local\\com.pulseframe.app\\engine-env\\python.exe" -m pulseframe_analysis.agentapi serve-http "C:\\Users\\you\\Documents\\PULSEFRAME\\Exit Plan.pulseframe" --port 8765' };
    case "agent": if (x.action === "proposals" && location.search.includes("scene=directorchat")) return { proposals: [
      { id: "p1", tool: "set_director_style", args: { id: "coogler" }, reason: "Warm, close and community-minded.", status: "pending", actor: "chat", created: now - 20 }] };
      return x.action === "proposals" ? { proposals: [
      { id: "p1", tool: "set_take_window", args: { shots: ["S08-05"], fit: { mode: "tail" } }, reason: "The hug and the child dissolving come at the end of the take.", status: "pending", actor: "agent:claude", created: now - 300 },
      { id: "p2", tool: "render_shots", args: { shots: ["S08-05"], provider: "fal", model: "minimax-h3/image-to-video" }, reason: "The take never shows the child vanishing; ask for that beat alone.", status: "pending", actor: "agent:claude", created: now - 200, cost: { usd: null, shots: 1, provider: "fal" } },
      { id: "p3", tool: "set_take_window", args: { shots: ["S02-03", "S05-02"], fit: { mode: "tail" } }, reason: "", status: "applied", actor: "agent:claude", created: now - 4000 }] } : {};
    case "guardian": return { level: "warn", findings: [], plan: "directed", summary: { shots: 76, with_take: 76, no_take: 0, unused_shots: 62, unused_s: 126.1, frozen_shots: 0, frozen_s: 0, not_approved: 55, unreadable: 0 },
      rows: ([["S08-05", 2.5, 4.46, "tail", 1.96], ["S02-03", 2.0, 4.04, "head", 0], ["S05-02", 2.0, 4.04, "head", 0], ["S06-03", 1.5, 4.04, "head", 0], ["S01-07", 2.5, 4.04, "tail", 1.54], ["S03-01", 3.0, 4.04, "head", 0]] as [string, number, number, string, number][]).map(([shot, slot, take, mode, in_s], i) => ({
        shot, scene: "Scene", start: i * 3, end: i * 3 + slot, slot_s: slot, take: { id: "t" + i, output: "x.mp4", kind: "video", seconds: take }, approved: false, locked: false, fit: mode === "tail" ? { mode: "tail" } : null,
        plan: { mode, in_s, speed: 1, used_s: slot, unused_s: take - slot, frozen_s: 0 }, leftover_s: mode === "tail" ? 0 : take - slot, flags: mode === "tail" ? [] : ["unused"], decision: mode === "tail" ? "chosen" : null })) };
    case "fit": return x.action === "list" ? { rows: [], summary: {} } : { set: [], locked: [] };
    case "golden": return { video: new Array(70).fill("x"), still: ["a", "b"], none: [], stale: [] };
    case "pacing": return x.action === "report" ? { summary: { shots: 76, too_many_beats: 3, clip_longer: 70, short: 0 }, shots: [
      { shot: "S08-05", scene: 8, start: 143.8, seconds: 2.5, beats: ["Close-up of Amara's open hand and Sege covering it.", "Wide shot of the rusted gate opening behind Sege.", "Medium shot of adult Sege embracing Young Sege as the child dissolves into light."], budget: 1, fits: false, needs_s: 5, take_seconds: 4.46, issues: ["too_many_beats", "clip_longer"],
        advice: { focus_beat: 2, focus_text: "", or_lengthen_to_s: 5, message: "" } },
      { shot: "S06-07", scene: 6, start: 120, seconds: 1.5, beats: ["Match cut from Sege's bare foot to a leather shoe on the wet platform.", "Rear tracking shot of Sege carrying the suitcase toward the train."], budget: 1, fits: false, needs_s: 3, take_seconds: 4.04, issues: ["too_many_beats", "clip_longer"],
        advice: { focus_beat: 0, focus_text: "", or_lengthen_to_s: 3, message: "" } },
      { shot: "S05-02", scene: 5, start: 90, seconds: 2, beats: ["Extreme close-up of Sege's fingers becoming rigid.", "Intimate profile shot of their kiss."], budget: 1, fits: false, needs_s: 3, take_seconds: 4.04, issues: ["too_many_beats", "clip_longer"],
        advice: { focus_beat: 1, focus_text: "", or_lengthen_to_s: 3, message: "" } }] } : {};
    case "export_project": return { path: "C:\\Users\\you\\Documents\\PULSEFRAME\\Exit Plan.pulseframe\\exports\\Exit Plan - Cinema.mp4", preset: "Cinema 2.39:1", width: 1920, height: 804, fps: 24, duration: 191.44, shots: 76, rendered: 76, draft: false, loudness: { lufs: -14.6, range_lu: 6.2, true_peak_db: -1.3 },
      validation: { status: "warn", summary: "Footage left out: 124.1 s is left out of 71 shots; 67 of them (117.7 s) with no decision recorded: the film shows the start of the take. Choose which part to use.", lost_s: 124.1, undecided_shots: ["S01-01"], report: "C:\\Users\\you\\Documents\\PULSEFRAME\\Exit Plan.pulseframe\\exports\\export_report.json",
        checks: ([["duration", "Film length against the song", "pass", "4595 pictures for a 191.44 s song, within one frame."], ["ledger", "Frames per shot", "pass", "All 76 pieces have exactly the frames planned (4595 in all)."],
          ["lost", "Footage left out", "warn", "124.1 s of footage is left out of 71 shots; 67 of them (117.7 s) with no decision recorded: the film shows the start of the take. Choose which part to use."],
          ["picture", "Right picture shown", "pass", "65 shots compared with their takes: each shows the part the plan says (6 nearly still or very short shots could not be told apart)."], ["black", "Unplanned black", "pass", "No black stretch beyond the planned dips and gaps."],
          ["frozen", "Frozen picture", "pass", "No frozen picture."], ["media", "Media present", "pass", "All 76 planned shots have a take that can be read."], ["sync", "Sound starts with the song", "pass", "The first sound is at 0.30 s in the song and 0.30 s in the film, within one frame."]] as [string, string, string, string][])
          .map(([id, title, status, summary]) => ({ id, title, status, summary, details: id === "lost" ? [{ shot: "S01-01" }, { shot: "S01-02" }] : [] })) } };
    case "refgen": if (scene === "asset-generation") return x.action === "estimate" ? { usd: 0.05, basis: "Documentation example only", title: "Example image editor", refs_asked: 1, refs_sent: 1 }
      : { candidates: [], jobs: [{ id: "demo-result", asset_id: "c1", asset_name: "Sege", state: "ready", output: "s1.png", created: now }] }; return null;
    case "library": if ((scene === "proportions" || scene === "asset-generation") && x.action === "library") {
        const profile = createProfile("c1", "elongated");
        return { items: [{ id: "c1", kind: "character", name: "Sege", files: ["s1.png"], notes: "Mid-thirties, linen shirt, bracelet", proportions: { profile, words: describe(profile) } }], assign: { project: ["c1"], scenes: {}, shots: {} } };
      } else if (x.action === "library") return { items: [
        { id: "c1", kind: "character", name: "Sege", files: ["s1.png", "s2.png"], notes: "Mid-thirties, linen shirt, bracelet", sheet: true }, { id: "c2", kind: "character", name: "Amara", files: ["s3.png"], sheet: true },
        { id: "s1", kind: "set", name: "Kitchen, morning", files: ["s4.png"], notes: "Warm light, radio on" }, { id: "s2", kind: "set", name: "Night train platform", files: ["s5.png"] },
        { id: "p1", kind: "prop", name: "Red toy car", files: ["s6.png"] }, { id: "st1", kind: "style", name: "Painterly warm", files: ["s2.png"] }],
        assign: { project: ["c1", "st1"], scenes: { "2": { add: ["s1"] } }, shots: {} } };
      if (x.action === "bible") return { world: "", tone: "", rules: "", avoid: "" };
      if (x.action === "storyboard") return { plan: "p", shots: ids.map((id, i) => ({ id, scene: 1, start: i * 6, end: i * 6 + 5, beat: "", performers: [], status: "ready", locked: false, approved: null, thumb_src: `t${i}.png`, thumb_source: "keyframe", preview: null, keyframe: still(i), versions: [], references: [] })), library: { characters: [], places: [], props: [], styles: [] } }; if (x.action === "thumbs") return Object.fromEntries(((x.data?.srcs as string[]) ?? []).map((s, i) => [s, still(i + s.length)])); return null;
    case "list_styles": return styles.styles;
    case "direction_library":
      if (x.action === "list") return { directions, current: "wong-kar-wai-mood" };
      if (x.action === "match") return { matches: ["french-new-wave", "wong-kar-wai-mood", "lagos-nights", "cairo-cinema", "chinese-wuxia", "bollywood-spectacle", "ghibli-pastoral", "thai-dreamlike"].map((id, i) => ({ id, score: 1, why: i < 3 ? ["tempo 120 BPM fits", "mid energy", "mood: romantic"] : [] })), song: { bpm: 120, energy: "mid", moods: ["Romantic", "Intimate"] } };
      return null;
    case "supervisor": return { items: [
      { id: "i1", shot: "S01-02", source: "keyframe check", severity: "major", title: "Fused hands", detail: "The held hands are fused into one mass; the fingers can't be told apart.", fix: "Redraw with the hands apart and five fingers each.", kind: "image", render: null, actions: ["fix", "regenerate", "accept", "ignore"], status: "open" },
      { id: "i2", shot: "S02-02", source: "take review", severity: "minor", title: "Soft left hand", detail: "The left hand is soft and slightly out of focus.", fix: "", kind: "video", render: null, actions: ["regenerate", "accept", "ignore"], status: "open" },
      { id: "i3", shot: "S01-04", source: "continuity", severity: "info", title: "Jacket colour changes", detail: "The jacket is blue here and green in the shot before.", fix: "", kind: "image", render: null, actions: ["accept", "ignore"], status: "open" }],
      groups: [], summary: { open: 3, major: 1, minor: 1, info: 1, decided: 0, ready: false } };
    case "director_audit": return x.action === "audit" ? { planned: 70, directed: 76, ok: false, drops: [], uncovered: [], merges: [
      { shot: "S01-02", scene: 1, start: 13, end: 15, duration: 2, check: true, risks: ["different people are the focus of each beat", "two separate lyric or dialogue lines fall in one shot (only one can be lip-synced)"], note: "All scripted beats are preserved in order; the final match cut also carries the aftermath so the scene lands without an extra cut.",
        sources: [{ id: "S01-02", cue: ["Survival instinct"], people: ["Amara", "Sege"], description: "Wide establishing shot of the warm kitchen with Amara preparing tea. Then: close-up of Amara smiling at Sege." }, { id: "S01-03", cue: [], people: ["Sege"], description: "Over Sege's shoulder as his imaginary duplicate packs behind him." }] },
      { shot: "S01-05", scene: 1, start: 27, end: 29, duration: 2, check: false, risks: ["each of the 2 actions gets under 2 seconds"], note: "", sources: [{ id: "S01-05", cue: [], people: [], description: "Rapid push into the dark childhood corridor." }, { id: "S01-06", cue: [], people: ["Young Sege"], description: "Low medium shot of Young Sege sitting with the red toy car." }] },
      { shot: "S02-01", scene: 2, start: 31, end: 33, duration: 2, check: false, risks: [], note: "", sources: [{ id: "S02-01", cue: [], people: ["Sege"], description: "Intimate profile of their kiss." }, { id: "S02-02", cue: [], people: ["Amara"], description: "Close-up of Amara laughing gently." }] }] } : null;
    case "review_backlog": return { unchecked: 0 };
    case "lipsync_check": return { shots: 0 };
    case "acting": return { arc: { sections: ["verse", "chorus", "bridge"], characters: ["Sege", "Amara"], arcs: { Sege: { points: [], source: null }, Amara: { points: [], source: null } } }, business: { Sege: [], Amara: [] } };
    case "performance": return { profiles: [{ id: "natural", label: "Natural", blurb: "Truthful, everyday acting. Small motivated gestures; the default." }, { id: "restrained", label: "Restrained", blurb: "Held back, internal. Emotion shows in the eyes and breath, not the face." }, { id: "expressive", label: "Expressive", blurb: "Open and readable. Clear faces and gestures, still grounded." }, { id: "dramatic", label: "Dramatic", blurb: "Heightened, cinematic. Big emotional beats, strong poses, held moments." }, { id: "energetic", label: "Energetic", blurb: "High energy for up-tempo songs: movement, rhythm, performance to camera." }], default: "dramatic", set: true, scenes: {}, characters: {}, shots: {} };
    case "overlays": return x.action === "list" ? layerList : null;
    case "colour_match": return colourState;
    case "lighting": return lightingPlan;
    case "cleanup": return cleanupScan;
    case "director_chat":
      if (x.action === "history") return { messages: [] };
      if (x.action === "who") return { provider: "openai", name: "OpenAI", local: false, model: "" };
      return { reply: "I've proposed directing it in Ryan Coogler's manner: warm, close and community-minded. Apply it when you are ready; your look won't change.", mode: "propose", proposals: ["p1"],
        steps: [{ tool: "list_director_styles", status: "done" }, { tool: "set_director_style", args: { id: "coogler" }, status: "proposed", proposal: "p1" }] };
    case "director_style": {
      const row = (id: string, name: string, region: string, tagline: string) => ({ id, name, region, tagline, look: null });
      const styles = [row("spielberg", "Steven Spielberg", "United States", "Wonder, awe and the human face"), row("coogler", "Ryan Coogler", "United States", "Warm, intimate, rooted in community and legacy"),
        row("matsoukas", "Melina Matsoukas", "United States", "Rich colour, fashion-led and intimate"), row("bong", "Bong Joon-ho", "South Korea", "Genre-blending social drama, precise and surprising"),
        row("park-chan-wook", "Park Chan-wook", "South Korea", "Baroque, immaculate, darkly romantic"), row("kemi-adetiba", "Kemi Adetiba", "Nigeria", "Glossy, bold, ambitious Lagos"),
        row("kunle-afolayan", "Kunle Afolayan", "Nigeria", "Period craft, suspense and Yoruba heritage"), row("sembene", "Ousmane Sembène", "Africa (Senegal)", "Social realism and the griot's voice"),
        row("wanuri-kahiu", "Wanuri Kahiu", "Africa (Kenya)", "Joyful, neon-bright Afrofuturist romance"), row("wong-kar-wai", "Wong Kar-wai", "China / Hong Kong", "Neon longing and smeared, romantic time")];
      const cur = { id: "kemi-adetiba", name: "Kemi Adetiba", tagline: "Glossy, bold, ambitious Lagos", craft: [], shot_seconds: [2, 5], cutting: "polished and rhythmic, cut to the music", camera: "", light: "", performance: "", motifs: [], look: null };
      return { style: cur, treatment: "", styles };
    }
    case "keyframe_set":
      if (x.action === "style_status") return { scored: 28, keyframes: 28, drifting: ["S08-01", "S03-02", "S04-03", "S05-04", "S07-06"], threshold: 7, scores: {}, remake_shots: ["S08-01", "S03-02", "S04-03", "S05-04", "S07-06"], remake_usd: 0.3 };
      if (x.action === "check_plan") return { flagged: [{ shot: "S01-02", image: "s2.png", state: "fail", locked: false, detail: "The held hands are fused into one mass; the fingers can't be told apart." }, { shot: "S02-02", image: "s3.png", state: "look", locked: false, detail: "The left hand is soft." }], shots: ["S01-01", "S01-04", "S02-02"], already: ["S01-02"], skipped: [], usd_est: 0.06, can_check: true, unavailable: "" };
      if (x.action === "remake_plan") return { shots: ["S01-02"], skipped: [], usd_est: 0.1 };
      if (x.action === "remodel_plan") return { target: { provider: "kie", model: "google/nano-banana-edit", label: "Nano Banana", price_usd: 0.03 }, shots: ["S01-02", "S01-05", "S02-01"], from: [], skipped: [{ shot: "S01-04", reason: "your own picture" }], used: [{ provider: "kie", model: "google/nano-banana-edit", count: 9 }, { provider: "kie", model: "gpt/gpt-image-2-5-flare-image-to-image", count: 3 }], usd_est: 0.75 };
      if (x.action === "swap_status") return { making: 1, ready: 2, failed: 0, shots_ready: [], reasons: {} };
      return null;
    case "frames":
      if (x.action === "get") return { "S01-01": { start: "s1.png", start_mode: "keyframe", end: "s2.png", end_mode: "own", end_state: "Amara places her open hand on the wet platform beside the open suitcase, and Sege gently covers it with his own. Adult Sege kneels alone, his arms empty, warm golden particles settling on his chest. Young Sege is gone; no child anywhere in the picture.", next: "S01-02", prev: null, next_has_start: false } };
      if (x.action === "support") return { title: "Seedance 2", shots: { "S01-01": { model: "bytedance/seedance-2", swapped: false, supports_end: true, proven: true, end: "project:s2.png" } } };
      if (x.action === "options") return { "S01-01": { chosen: "s2.png", active: 0, options: [{ job: "o1", image: "s2.png", model: "Nano Banana", rejected: false }, { job: "o2", image: "s3.png", model: "Nano Banana", rejected: false }] } };
      if (x.action === "ideas") return { end: [{ label: "Young Sege is gone", text: "Young Sege is gone from the picture: the place where he stood is empty. Amara and Sege stay exactly as they were. Soft light settles where he stood." }, { label: "Where the last beat lands", text: "Adult Sege embracing Young Sege as the child dissolves into light." }],
        prompt: "Amara places her open hand on the wet platform beside the open suitcase, and Sege gently covers it with his own. Behind him a rusted childhood gate opens silently. Young Sege, an eight-year-old boy in a faded school shirt, walks through. Adult Sege kneels and embraces him as the child dissolves into soft warm particles that settle into Sege's chest.",
        move: "Adult Sege embracing Young Sege as the child dissolves into light. The camera holds steady. The light fades and Young Sege is gone, leaving Amara and Sege calm in the same place. One continuous movement from the first picture to the last." };
      return null;
    case "hand_fix": return x.action === "plan" ? { model: { label: "Nano Banana", price_usd: 0.03 }, variants: 1, usd_est: 0.03 } : null;
    case "retry_cheaper": return { can: true, original_usd: 0.9, options: [
      { provider: "fal", model: "fal-ai/wan/v2.2-a14b/image-to-video/turbo", label: "Wan 2.2 Turbo", price_usd: 0.1, cheaper: true, saves_usd: 0.8, strength: "A cheap, quick Wan; proven to land on an end picture.", warning: "" },
      { provider: "kie", model: "wan/3-0-video", label: "Wan 3.0", price_usd: 0.45, cheaper: true, saves_usd: 0.45, strength: "Low price. PULSEFRAME's Balanced video choice.", warning: "" }] };
    case "routing":
      if (x.action === "pick") return (x.data as { kind?: string } | undefined)?.kind === "video" ? { provider: "kie", model: "wan/3-0-video", label: "Wan 3.0", free: false, mode: "balanced", verified: true, price_usd: 0.45 } : { provider: "kie", model: "google/nano-banana-edit", label: "Nano Banana", free: false, mode: "balanced", verified: true, price_usd: 0.03 };
      if (x.action === "models") return { video: [row("Seedance 2", "kie", "bytedance/seedance-2", 0.9, true, { strength: "Takes a start and an end picture, can also use reference pictures, video and sound, and can speak lines.", consider: "For shots that must land on an end frame and shots with sung or spoken lines.", watch: "Costs more per shot." }), row("Wan 3.0", "kie", "wan/3-0-video", 0.45, true, { strength: "Low price. PULSEFRAME's Balanced video choice.", consider: "For a whole video on a budget.", watch: "" }), row("Kling", "kie", "kling-2.6/image-to-video", 0.7, true), row("Hailuo 2.3", "fal", "fal-ai/minimax/hailuo-2.3/standard/image-to-video", 0.5, false)],
        image: [row("Nano Banana", "kie", "google/nano-banana-edit", 0.03, true, { sees_references: true }), row("GPT Image 2.5 Flare", "kie", "gpt/gpt-image-2-5-flare-image-to-image", 0.25, true, { sees_references: true, strength: "Follows detailed instructions closely and draws clean, readable text. Sees your character sheets.", consider: "For hero shots and anything with writing in it.", watch: "Costs the most of the picture models." }), row("Seedream 4.5", "kie", "seedream/4-5-edit", 0.06, true, { sees_references: true })], advice: "Use one picture model for the whole project. Two models draw people, light and colour differently, so mixing them across keyframes can make a character look different from shot to shot." };
      return { mode: "balanced", chosen: true, budget_usd: 25, spent_usd: 7.4, remaining_usd: 17.6, online: true, auto_retry: false, pins: {},
        modes: [{ id: "local", label: "Local First", blurb: "Only this computer: ComfyUI, a local AI model, moving stills. Free and works offline." }, { id: "cheapest", label: "Cheapest", blurb: "The lowest real price per shot among proven models." }, { id: "balanced", label: "Balanced", blurb: "The cheapest proven cloud models." }, { id: "premium", label: "Premium", blurb: "The best proven models." }],
        video: { provider: "kie", model: "wan/3-0-video", label: "Wan 3.0", free: false, mode: "balanced", verified: true, price_usd: 0.45 }, image: { provider: "kie", model: "google/nano-banana-edit", label: "Nano Banana", free: false, mode: "balanced", verified: true, price_usd: 0.03 },
        brain: { provider: "openai", local: false }, works_offline: ["Moving stills and your own media", "Export"],
        consistency: { image_models: [{ provider: "kie", model: "google/nano-banana-edit", label: "Nano Banana", count: 9 }, { provider: "kie", model: "gpt/gpt-image-2-5-flare-image-to-image", label: "GPT Image 2.5 Flare", count: 3 }], mixed: true, pinned: false, advice: "" } };
    case "compose": {
      if (x.action === "library_list") return [
        { id: "a1b2c3d4e5", name: "Slow walk", seconds: 8.2, width: 1080, height: 1920, added: now, thumb: null, tags: ["walk", "slow"], path: `${DIR}/v1.mp4` },
        { id: "b2c3d4e5f6", name: "Salsa step", seconds: 12.4, width: 1080, height: 1920, added: now, thumb: null, tags: ["dance"], path: `${DIR}/v2.mp4` },
        { id: "c3d4e5f6a7", name: "Runway turn", seconds: 6, width: 1080, height: 1920, added: now, thumb: null, tags: ["walk", "fashion"], path: `${DIR}/v3.mp4` }];
      if (x.action === "models") return { start_end: [], references: [], motion: [] };
      if (x.action === "state") return { shot: "S01-01", shot_seconds: 6, video: null, video_seconds: null, image: "s1.png", image_is_start: true, orientation: "video", quality: "std", background: "video", note: "", notes: [], ready: false, missing: ["a motion video"], prompt: { mode: "auto", text: "", only: false } };
      return null;
    }
    case "overnight": {
      if (x.action === "start") return { needs_confirm: true, cloud: true, keyframes: 11, keyframe_usd: 0.4, keyframe_model: "Seedream 5.0 Pro", keyframe_provider: "kie", videos: 11, video_usd: 4.95, video_model: "Kling 3.0 Turbo",
        video_provider: "kie", total_usd: 5.35, suggested_cap: 7, missing_references: 0, shots: 11 };
      const running = (window as unknown as { __MMF_RUN__?: string }).__MMF_RUN__;
      if (running === "run") return { active: true, cloud: true, cap_usd: 7, spent_usd: 2.1, room_usd: 4.9, with_keyframe: 11, with_video: 4, described: 11, shots: 11 };
      if (running === "stopped") return { active: false, cloud: true, cap_usd: 3, spent_usd: 2.45, stopped: "cap", with_keyframe: 11, with_video: 4, described: 11,
        message: "Stopped at your $3.00 cap: about $2.45 is spent and the next video (about $0.45) does not fit. 7 shots still have no video. Raise the cap to carry on; everything made is kept." };
      return { active: false };
    }
    case "motion": {
      const co = [{ key: "position", label: "Where", type: "choice", choices: ["top", "middle", "bottom"], default: "bottom" }, { key: "upper", label: "Capital letters", type: "bool", default: false },
                  { key: "color", label: "Colour", type: "colour", default: "#ffffff" }, { key: "size", label: "Size", type: "number", min: 0.03, max: 0.15, default: 0.07 }];
      const presets = [
        { id: "lyrics_clean", name: "Lyrics: clean", kind: "lyrics", description: "Each line fades in and out, simple and easy to read.", options: co },
        { id: "lyrics_pop", name: "Lyrics: pop", kind: "lyrics", description: "Each line pops in, lively and playful.", options: co },
        { id: "lyrics_energy", name: "Lyrics: follow the song's energy", kind: "lyrics", description: "Quiet sections fade softly, middling ones rise, and the loudest ones hit on the song's strong beats, a little bigger. Decided once from the song map.", options: co },
        { id: "title_card", name: "Title card", kind: "title", description: "A big title with a subtitle under it, at the time you choose.", options: [{ key: "title", label: "Title", type: "text", required: true }, { key: "subtitle", label: "Subtitle", type: "text", default: "" }] },
        { id: "section_labels", name: "Section labels", kind: "structure", description: "A small label (Verse 1, Chorus...) sliding in at the start of each section of the song.", options: [{ key: "color", label: "Colour", type: "colour", default: "#ffffff" }] }];
      if (x.action === "plan") return { preset: "lyrics_energy", count: 64, replaces: 0, notes: ["21 quiet, 24 middling and 19 loud lines."], sample: [{ text: "My mind dey pack bag", start: 19.3, end: 22.2, anim: "rise", kind: "text" }, { text: "Before trouble land", start: 22.2, end: 24.6, anim: "rise", kind: "text" }, { text: "Na the city dey call me", start: 62.5, end: 65, anim: "accent", kind: "text" }] };
      return { presets, applied: { lyrics_clean: 64 }, song: { lines: 64, sections: 10, duration: 196.72, tempo: true }, layers: 66, max_layers: 200 };
    }
    case "editing": {
      const ids = ["S01-01", "S01-02", "S01-03", "S02-01", "S02-02"];
      const ends = [3.2, 6.1, 9.4, 12.0, 15.5];
      const cuts = ids.slice(0, -1).map((id, i) => ({ left: id, right: ids[i + 1], at: ends[i], left_s: Math.round((ends[i] - (ends[i - 1] ?? 0)) * 100) / 100, right_s: Math.round((ends[i + 1] - ends[i]) * 100) / 100 }));
      return { revision: 2, cuts, shots: ids.map((id, i) => ({ id, start: ends[i - 1] ?? 0, end: ends[i], scene: i < 3 ? 1 : 2 })), recipes: { "S01-02": { reverse: true, freeze: { where: "end", seconds: 0.8 } } }, grid: [],
        history: [{ rev: 2, at: 0, what: "moved the cut between S01-01 and S01-02 to 3.20 s" }], can_undo: true, can_redo: false, snap_s: 0.25, min_shot_s: 0.5, total_s: 196.72 };
    }
    case "grading": {
      const warm = { temperature: 0.25, contrast: 0.12, saturation: 0.1 };
      if (x.action === "preview") return { before: "s1.png", after: "s1g.png" };
      if (x.action === "preview_clip") return { before: "v1.mp4", after: "v1.mp4" };
      return { revision: 3, grades: { film: warm, scenes: { "2": { exposure: -0.3, tint: 0.1 } }, shots: {} },
        luts: [{ id: "0123456789abcdef", name: "Soft film print", kind: "creative", space_in: "rec709", space_out: "rec709", dims: 3, size: 17, favorite: true },
               { id: "fedcba9876543210", name: "Camera log to Rec.709", kind: "technical", space_in: "log", space_out: "rec709", dims: 3, size: 33, favorite: false }],
        presets: [{ name: "Warm evening", grade: warm }],
        ranges: { exposure: [-3, 3, 0], brightness: [-1, 1, 0], contrast: [-1, 1, 0], highlights: [-1, 1, 0], shadows: [-1, 1, 0], whites: [-1, 1, 0], blacks: [-1, 1, 0], saturation: [-1, 1, 0], vibrance: [-1, 1, 0], hue: [-180, 180, 0],
          temperature: [-1, 1, 0], tint: [-1, 1, 0], gamma: [-1, 1, 0], lift: [-1, 1, 0], gain: [-1, 1, 0] },
        swing: { film: { clipped_whites: false, crushed_blacks: false } }, history: [{ rev: 3, at: 0, what: "set the film grade" }], can_undo: true, can_redo: false,
        spaces: ["rec709", "srgb", "log", "hdr_pq", "hdr_hlg", "dci_p3", "other"], picture_space: "rec709",
        shots: [{ id: "S01-01", scene: 1, heading: "THE CITY THAT NEVER STOPS RAINING" }, { id: "S01-02", scene: 1, heading: "THE CITY THAT NEVER STOPS RAINING" }, { id: "S02-01", scene: 2, heading: "THE PLATFORM" }] };
    }
    case "presets": {
      const pr = (id: string, type: string, name: string, description: string, over: Record<string, unknown> = {}) => ({ id, type, group: type, name, description, use: "", version: 1, includes: [], settings: {}, complexity: 1,
        mine: false, favorite: false, recent: false, in_stack: false, suggested: null, ...over });
      const rows = [
        pr("narrative_music_video", "production", "Narrative music video", "A story told through the song, with natural acting.", { includes: ["natural_acting", "youtube_16_9"] }),
        pr("animated_musical", "production", "Animated musical", "Expressive animated characters in a stylised 3D world.", { includes: ["expressive_animation", "stylized_3d_animation", "youtube_16_9"], complexity: 3 }),
        pr("afrobeat_narrative", "treatment", "Afrobeat / Afrofusion narrative", "A story-led treatment where the groove stays in the music and the acting stays restrained unless the story asks for more.",
          { includes: ["restrained_emotional"], suggested: { score: 3, why: "The song's energy is mid and 112 BPM is in its range." } }),
        pr("ballad", "treatment", "Ballad", "Slow, restrained and held, with a pause before the first move.", { includes: ["restrained_emotional"], favorite: true }),
        pr("restrained_emotional", "performance", "Restrained emotional", "Held back and internal: the feeling shows in the eyes and breath, not the face.", { settings: { acting: "restrained" } }),
        pr("natural_acting", "performance", "Natural acting", "Truthful everyday acting with small motivated gestures.", { settings: { acting: "natural" } }),
        pr("expressive_animation", "performance", "Expressive animation", "Open, readable faces and gestures with selective exaggeration."),
        pr("cinematic_storybook_2_5d", "visual", "Cinematic Storybook 2.5D", "Illustrated storybook frames with layered depth, matte painted materials and graphic shadows.", { settings: { look: "cinematic-storybook-25d" } }),
        pr("stylized_3d_animation", "visual", "Stylised 3D animation", "Appealing stylised 3D characters and sets."),
        pr("anime_look", "visual", "Anime", "Clean line art and cel shading with expressive eyes."),
        pr("youtube_16_9", "delivery", "YouTube 16:9", "The standard widescreen music video."),
        pr("vertical_9_16", "delivery", "Vertical 9:16", "Tall frames for TikTok, Reels and Shorts."),
      ];
      if (x.action === "plan") return { stack: ["afrobeat_narrative", "cinematic_storybook_2_5d"], order: [], notes: ["This changes the film's look for pictures and videos made from now on. Pictures and takes already made stay as they are, and a scene or shot with its own look keeps it.", "Nothing is regenerated, no provider is called and nothing is spent: only settings change, and every change can be undone."],
        changes: [{ key: "acting", status: "new", now: "natural", to: "restrained", by: "restrained_emotional", set: false }, { key: "controls", status: "new", now: {}, to: { intensity: -1, exaggeration: -1, movement: "reduce" }, by: "restrained_emotional", set: false },
          { key: "look", status: "yours", now: "low-poly", to: "cinematic-storybook-25d", by: "cinematic_storybook_2_5d", set: true }] };
      if (x.action === "apply") return { changed: ["acting", "controls"], kept: ["look"], same: [], plan: null };
      return { presets: rows, stack: [], types: ["production", "treatment", "performance", "visual", "delivery"], applied: 1, has_project: true, song: { bpm: 112, energy: "mid", energy_mean: 6.2 }, current: null,
        look_names: { "cinematic-storybook-25d": "Cinematic Storybook 2.5D", "low-poly": "Low-poly 3D" } };
    }
    case "performance_director": {
      // Exit Plan as the Performance Director would hold it: a draft emotion map, one profile, a few beats. Kept while the page is open so editing and saving can be tried.
      type Row = Record<string, unknown>;
      const w = window as unknown as { __pd?: { emotion_map: Row[]; profiles: Record<string, unknown>; beats: Row[] } };
      const d = (w.__pd ??= {
        emotion_map: [
          { id: "e1", start: 0, end: 30, section: "Verse 1", lines: [0, 1], felt: "dread of being left", shown: "easy composure", meaning: "He is ready to run before anything goes wrong.", intensity: 6, tension: 7, turning_point: false, note: "", source: "ai" },
          { id: "e2", start: 30, end: 50, section: "Chorus 1", lines: [2, 3], felt: "a loop of escape plans", shown: "stillness", meaning: "The plan repeats in his head.", intensity: 8, tension: 9, turning_point: false, note: "", source: "you" },
          { id: "e3", start: 80, end: 100, section: "Bridge", lines: [4], felt: "dawning trust", shown: "a small exhale", meaning: "This partner is not the people who hurt him.", intensity: 5, tension: 3, turning_point: true, note: "A guess from the words alone: it cannot tell irony or subtext. Edit it, or use the AI read.", source: "keywords" }],
        profiles: { Sege: { inner: "terrified the relationship will collapse", outer: "easy confidence", motivation: "To stay", history: "", movement: "Contained", voice: "", style: "", fears: ["being left"], vulnerabilities: [], triggers: ["a closing door"], defenses: ["humour"], mannerisms: ["glances at the exit"], changes: [{ section: "Bridge", shift: "lets his shoulders drop" }], source: "you" } },
        beats: [
          { id: "b1", t: 4, duration: 5, cue: "lyric", anchor: "on", lyric: 0, character: "Sege", intention: "stay present while braced to leave", obstacle: "his body is already planning the exit", tactic: "keeps his hands still and checks the door in small glances", action: "glances toward the door, then back at Amara", face: "", eyes: "returns to the door twice", posture: "shoulders tighten, hands still", gesture: "", intensity: 3, camera: "medium close-up, door soft behind", continuity: "", hold: false, source: "ai" },
          { id: "b2", t: 88, duration: 4, cue: "lyric", anchor: "after", lyric: 4, character: "Sege", intention: "let the present be different", obstacle: "old reflex to brace", tactic: "lets the breath out slowly while holding her gaze", action: "lets out a slow breath", face: "", eyes: "stays on Amara", posture: "shoulders drop a little", gesture: "", intensity: 2, camera: "close-up", continuity: "", hold: true, source: "ai" }],
      });
      const lines = [{ index: 0, text: "My mind dey pack bag", section: "Verse 1", start: 4, end: 7 }, { index: 1, text: "Before trouble land", section: "Verse 1", start: 7, end: 10 },
        { index: 2, text: "Exit plan", section: "Chorus 1", start: 32, end: 34 }, { index: 3, text: "Inside my head again", section: "Chorus 1", start: 34, end: 37 }, { index: 4, text: "This woman no be my past", section: "Bridge", start: 84, end: 88 }];
      const presets = { more_restrained: "More restrained", more_vulnerable: "More vulnerable", more_tension: "More tension", less_exaggerated: "Less exaggerated", longer_hesitation: "Longer hesitation", reduce_body_movement: "Reduce body movement", stronger_eye_contact: "Stronger eye contact", less_dancing: "Less dancing", more_intimate_framing: "More intimate framing", more_expressive: "More emotionally expressive" };
      const modes = { sing_camera: "Sings to the camera", sing_world: "Sings inside the story", acting: "Acting", instrumental: "Instrumental storytelling", dance: "Choreographed dance", movement: "Expressive movement", dialogue: "Spoken dialogue", still: "Stillness" };
      const price = { calls: 1, usd: 0.031, local: false, note: "A rough estimate from the size of the request; your provider's own price applies." };
      const text1 = "Inner and outer: Sege feels terrified the relationship will collapse but shows easy confidence. Performance beats, in order: 1 to 6 s: Sege glances toward the door, then back at Amara; eyes: returns to the door twice; posture: shoulders tighten, hands still (small). Sings inside the scene and does not look at the camera. Keep movement natural and grounded.";
      const shots = [
        { shot: "S01-01", scene: 1, start: 3, end: 11, performers: ["Sege", "Amara"], mode: { mode: "sing_world", label: "Sings inside the story", source: "auto", why: "Someone on screen sings this line. Choose 'sings to the camera' if they should look into the lens." }, settings: {}, beats: 1, text: text1, state: [{ name: "Sege", felt: "terrified the relationship will collapse", shown: "easy confidence", size: 3, turning_point: false }] },
        { shot: "S02-01", scene: 2, start: 31, end: 38, performers: ["Sege"], mode: { mode: "still", label: "Stillness", source: "you", why: "You chose this." }, settings: { intensity: -2, movement: "reduce" }, beats: 0, text: null, state: [] },
        { shot: "S03-01", scene: 3, start: 83, end: 92, performers: ["Sege", "Amara"], mode: { mode: "acting", label: "Acting", source: "auto", why: "The vocal here is a voice-over or a memory, so nobody on screen sings it." }, settings: {}, beats: 1, text: null, state: [] }];
      switch (x.action) {
        case "emotion_estimate": case "profile_estimate": case "beats_estimate": return price;
        case "emotion_write": case "profile_write": case "beats_write": return { written: 3, kept_yours: 0, model: "mock", dropped_dance: [] };
        case "emotion_guess": return { emotion_map: d.emotion_map, guessed: 1, kept_yours: 0 };
        case "emotion_set": d.emotion_map = ((x.data as { segments?: Row[] })?.segments ?? []); return { emotion_map: d.emotion_map };
        case "beats_set": d.beats = ((x.data as { beats?: Row[] })?.beats ?? []); return { beats: d.beats };
        case "profile_set": { const y = x.data as { character: string; profile: unknown }; d.profiles[y.character] = y.profile; return { profiles: d.profiles }; }
        case "profile_clear": delete d.profiles[(x.data as { character: string }).character]; return { profiles: d.profiles };
        case "overview": return { shots, modes, presets, overrides: { project: {} } };
        case "preset": case "reset": case "mode_set": return { ok: true };
        case "rehearsal": return { start: 0, end: 120, duration: 120, song: null, sections: [{ name: "Verse 1", start: 0, end: 30 }, { name: "Chorus 1", start: 30, end: 50 }, { name: "Bridge", start: 80, end: 100 }],
          cards: [{ shot: "S01-01", scene: 1, start: 0, end: 11,
            direction: { fields: [{ key: "mode", label: "Kind of moment", value: "Sings inside the story", from: "worked out" }, { key: "inner", label: "Felt", value: "Sege: terrified the relationship will collapse", from: "your choice" },
              { key: "outer", label: "Shown", value: "Sege: easy confidence", from: "your choice" }, { key: "response", label: "Does", value: "glances toward the door, then back at Amara", from: "accepted proposal" },
              { key: "camera", label: "Camera", value: "Medium close-up", from: "shot plan" }], missing: [], references: [] }, image: null, people: ["Sege", "Amara"], caption: text1, directed: true, mode: "Sings inside the story", beats: [{ t: 1, text: "Sege glances toward the door, then back at Amara" }] },
            { shot: "S02-01", scene: 2, start: 31, end: 38, image: null, people: ["Sege"], caption: "Sege alone in the room.", directed: false, mode: "Stillness", beats: [] }],
          lyrics: lines, markers: [{ t: 4, duration: 5, character: "Sege", action: "glances toward the door", hold: false }, { t: 88, duration: 4, character: "Sege", action: "slow breath", hold: true }], missing_pictures: ["S01-01", "S02-01"], cost_usd: 0,
          honest: "A rehearsal shows timing and acting intent with stills and the song. It cannot show motion, lip-sync or how a video model will act: only a real take can." };
        case "drafts": return { shots: ["S01-01", "S02-01"], options: [{ label: "Hailuo 02 Fast", provider: "kie", model: "hailuo/02-image-to-video-standard", per_shot_usd: 0.15, total_usd: 0.3, proven: true, note: "" }, { label: "Vidu Q3 Turbo", provider: "fal", model: "fal-ai/vidu/q3/image-to-video/turbo", per_shot_usd: 0.2, total_usd: 0.4, proven: false, note: "Not yet proven with a real render here." }], unpriced: [], how: "Pick Cheapest in the cost setting, then render these shots from the Video step: the price and your budget are shown and confirmed there. Nothing is sent from here." };
        case "video_fit": return { shot: "S01-01", needs: { mode: "Sings inside the story", people: 2, seconds: 8, start_picture: true, mouth: true },
          models: [{ label: "Seedance 2", provider: "kie", model: "bytedance/seedance-2", price_usd: 0.82, proven: true, readable: true, note: "", fits: ["starts from your approved picture", "takes 9 reference pictures for the 2 people", "can make sound itself (lip-sync is still better checked on a real take)"], gaps: [] },
            { label: "Hailuo 02 Fast", provider: "kie", model: "hailuo/02-image-to-video-standard", price_usd: 0.15, proven: true, readable: true, note: "", fits: ["starts from your approved picture", "starts from your picture, which already shows them together (it takes no separate reference pictures)"], gaps: ["its longest clip is 6 s; the shot is 8 s"] }],
          unknown: ["how well it controls the face and eyes", "how well it keeps each person looking like themselves", "how well it moves a body", "how well it handles two people interacting", "whether it keeps a drawn or clay look"],
          honest: "Fits and gaps come from each model's own request schema. How well a model acts (the face, the body, two people together, a drawn look) is not stated by any schema and is not measured here: judge it from a rehearsal and a low-cost draft." };
        default: return { ...d, cast: ["Sege", "Amara"], lines, duration: 120, mode_labels: modes, presets };
      }
    }
    case "providers":
      if (x.action === "seedream") return { model: "Seedream 5.0 Pro", kind: "image", video: false, auto: { available: true, recommended: true },
        routes: [{ provider: "kie", name: "Kie.ai", available: true, listed_usd: 0.035, models: { text: "seedream/5-pro-text-to-image", edit: "seedream/5-pro-image-to-image" }, source: "docs", verified: false, why_not: null },
          { provider: "fal", name: "fal.ai", available: false, listed_usd: 0.0675, models: { text: "bytedance/seedream/v5/pro/text-to-image", edit: "bytedance/seedream/v5/pro/edit" }, source: "docs", verified: false, why_not: "Add your fal.ai key in Settings." }],
        direct: { name: "ByteDance Direct", available: false, state: "unverified", reason: "ByteDance direct access could not be verified, so it is not offered. The BytePlus ModelArk (international) pages for Seedream 5.0 Pro could not be read, so its model id, endpoint, region, price and your account's access are unconfirmed.", needs: "" } };
      if (x.action === "seedream_auto") return { provider: "kie", model: "seedream/5-pro-image-to-image", usd: 0.035, basis: "7 credits", reason: "Kie.ai is the only connected route (about $0.035).", alternatives: [], needs_confirmation: false };
      return null;
    default: return null;
  }
});

// ---------------------------------------------------------------- the scenes
const noop = () => {};
const keys = { openai: true, fal: true, kie: true, google: false, elevenlabs: false } as never;
const take = (id: string, _shot: string, n: number, over: Record<string, unknown> = {}) => ({ id, n, state: "ready", provider: "kie", model: "bytedance/seedance-2", output: `v${n}.mp4`, kind: "video", created: n, cost: n === 1 ? 50 : 38, cost_unit: "credits", approved: n === 1, ...over });
const card = (children: ReactNode, width = 480) => <div className="sheet glass" style={{ width }}>{children}</div>;
const scenes: Record<string, () => ReactNode> = {
  "asset-generation": () => <AssetStudio dir={DIR} scenes={[]} onClose={noop} onChanged={noop} />,
  proportions: () => <AssetStudio dir={DIR} scenes={[]} onClose={noop} onChanged={noop} />,
  layers: () => <div style={{ width: 380, padding: 16 }} className="glass"><LayersPanel dir={DIR} selected="l1" onSelect={noop} onClose={noop} time={3} docked /></div>,
  layerlanes: () => <div style={{ width: 900, height: 120, position: "relative", background: "#10131a", overflow: "hidden" }}><LayerLanes dir={DIR} pps={40} duration={30} selected="l1" onSelect={noop} snap={[]} top={0} time={3} onSeek={noop} /></div>,
  library: () => <LibrarySheet dir={DIR} scenes={[{ number: 1, heading: "BEDROOM - BEFORE DAWN" }, { number: 2, heading: "KITCHEN - MORNING" }, { number: 3, heading: "MARKET - DAY" }]} onClose={noop} onChanged={noop} />,
  supervisor: () => <SupervisorSheet dir={DIR} onClose={noop} onReview={noop} onChanged={noop} />,
  acting: () => <PerformanceSheet dir={DIR} scenes={[{ number: 1, heading: "INT. SEGE'S BEDROOM - BEFORE DAWN" }, { number: 2, heading: "INT. SEGE'S KITCHEN - MORNING" }]} characters={["Sege", "Amara", "Young Sege"]} onClose={noop} onChanged={noop} />,
  colourmatch: () => <ColourMatchSheet dir={DIR} onClose={noop} />,
  review: () => <ReviewSheet dir={DIR} shots={shots} jobs={reviewJobs} inUse={{ "S01-03": "a1", "S02-02": "b1" }} keys={keys} onSelect={noop} onJobs={noop} onClose={noop} />,
  queue: () => <RenderQueueSheet dir={DIR} jobs={queueJobs} shots={shots} onJob={noop} onShow={noop} onReview={noop} onClose={noop} />,
  queuestalled: () => <RenderQueueSheet dir={DIR} jobs={stalledJobs} shots={shots} onJob={noop} onShow={noop} onReview={noop} onClose={noop} />,
  agents: () => <AgentSheet dir={DIR} onClose={noop} />,
  exportsheet: () => <ExportSheet dir={DIR} projectAspect="2.39:1" shots={76} rendered={76} title="Exit Plan" duration={191.44} onClose={noop} />,
  volume: () => <div className="transport" style={{ display: "inline-flex", padding: 16 }}><div className="volume"><button className="icon-btn" aria-label="Mute">🔊</button>
    <input type="range" min={0} max={1} step={0.01} defaultValue={0.45} aria-label="Volume" style={{ ["--v" as string]: "45%" }} /></div></div>,
  videotab: () => <div className="sheet glass" style={{ width: 640 }}><RenderPanel dir={DIR} shot={shots[0]} jobs={[]} director keys={keys} onQueued={noop} onSettings={noop} lookId="x" /></div>,
  advisor: () => <AdvisorSheet dir={DIR} onClose={noop} />,
  instruments: () => <InstrumentsSheet dir={DIR} onClose={noop} />,
  stylebible: () => <StyleBibleSheet dir={DIR} onClose={noop} />,
  direction: () => <DirectionSheet dir={DIR} onClose={noop} />,
  presets: () => <PresetLibrarySheet dir={DIR} onClose={noop} />,
  makefilm: () => { (window as unknown as { __MMF_RUN__?: string }).__MMF_RUN__ = ""; return <MakeMyFilmSheet dir={DIR} onClose={noop} />; },
  makefilmrun: () => { (window as unknown as { __MMF_RUN__?: string }).__MMF_RUN__ = "run"; return <MakeMyFilmSheet dir={DIR} onClose={noop} />; },
  makefilmstopped: () => { (window as unknown as { __MMF_RUN__?: string }).__MMF_RUN__ = "stopped"; return <MakeMyFilmSheet dir={DIR} onClose={noop} />; },
  motion: () => <MotionSheet dir={DIR} showcase="lyrics_energy" onClose={noop} />,
  editcuts: () => <EditCutsSheet dir={DIR} initialShot="S01-01" onClose={noop} />,
  colourstudio: () => <ColourStudioSheet dir={DIR} initialShot="S01-01" onClose={noop} />,
  presetsbrowse: () => <PresetLibrarySheet dir={null} initialStack={["ballad"]} onClose={noop} onUse={noop} />,
  performancedirector: () => <PerformanceDirectorSheet dir={DIR} onClose={noop} />,
  shotsummary: () => card(<ShotSummary ownLook="Low-poly 3D" onLook={noop} shot={{ id: "S05-01", start: 92.93, end: 98.92, section: "Bridge", performers: ["Sege (Black Nigerian, 30s, wearing a faded velvet blazer, eyes showing emotional weariness)", "Amara (Black Nigerian, 30s, wearing a silk blouse with intricate patterns, warm and comforting presence)"],
    emotion: "Tender but with hidden anxiety", performance_intensity: 4, purpose: "Establish the memory's warmth vs. the looming threat",
    beats: ["Location: Int. Modern Apartment — Another Evening. A happier memory. Amara and Sege laugh together over dinner. She leans against him. He smiles. For a moment, he seems completely at ease. Then she wraps her arms around him. His eyes drift toward the hallway. His smile fades. SUBJECTIVE VISUAL The hallway stretches unnaturally. The lights become colder. An EXIT sign flickers at the far end."] } as never} />, 380),
  integrity: () => <IntegritySheet dir={DIR} onClose={noop} />,
  newmodels: () => <NewModelsSheet dir={DIR} onClose={noop} />,
  voices: () => <VoicesSheet dir={DIR} onClose={noop} onChanged={noop} />,
  dancestudio: () => <DanceStudio dir={DIR} onClose={noop} />,
  watch: () => <WatchFilmSheet dir={DIR} onClose={noop} onShot={noop} />,
  checkup: () => <CheckupSheet dir={DIR} onClose={noop} onOpen={noop} onShot={noop} />,
  frameduo: () => <div className="sheet glass" style={{ width: 760 }}><FramesDuo dir={DIR} shot="S01-01" /></div>,
  retry: () => <RenderQueueSheet dir={DIR} jobs={queueJobs} shots={shots} onJob={noop} onShow={noop} onReview={noop} onClose={noop} />,
  keyframetools: () => <KeyframeTools dir={DIR} onClose={noop} />,
  directorstyle: () => <DirectorStyleSheet dir={DIR} onClose={noop} />,
  editpass: () => <EditPassSheet dir={DIR} onClose={noop} />,
  broll: () => <BrollSheet dir={DIR} duration={180} time={31} selected="C0001" zoom0={8} onClose={noop} />,
  production: () => <ProductionSheet dir={DIR} onClose={noop} />,
  productionauto: () => <ProductionSheet dir={DIR} onClose={noop} />,
  directorchat: () => <div style={{ height: "100vh", display: "flex", justifyContent: "flex-end" }}><AssistantPanel dir={DIR} open onOpen={noop} onFold={noop} /></div>,
  handfix: () => <HandFix dir={DIR} shot="S01-02" image="s2.png" onClose={noop} />,
  planbudget: () => <RoutingSheet dir={DIR} onClose={noop} />,
  lookcheck: () => card(<LookCheck dir={DIR} shots={ids} signature="S01-01=s1.png|S01-02=s2.png" onReroll={noop} />, 640),
  oneshot: () => <TestShotSheet dir={DIR} candidates={ids} suggested={{ id: "S01-03", why: ["a mouth to sync to the song", "a face close enough to judge"] }} provider="kie" label="Wan 3.0" modelId="wan/3-0-video" onQueued={noop} onCancel={noop}
    shots={ids.map((id, i) => ({ id, scene: 1, start: i * 6, end: i * 6 + 5, framing: "Close-up", beat: "Sege looks at the sea.", performers: ["Sege"], status: "ready", locked: false, approved: null, thumb_src: null, thumb_source: "keyframe", preview: null, keyframe: still(i), versions: [], references: [] })) as never} />,
  selectreview: () => <SelectReview dir={DIR} shots={ids.map((id, i) => ({ id, scene: 1, start: i * 6, end: i * 6 + 5, framing: ["Close-up", "Wide", "Medium", "Over the shoulder"][i % 4], beat: "", performers: [], status: "ready", locked: false, approved: null, thumb_src: null, thumb_source: "keyframe", preview: null, keyframe: still(i), versions: [], references: [] })) as never} sections={[{ label: "verse", group: "Verse 1", start: 0, end: 24 }, { label: "chorus", group: "Chorus", start: 24, end: 48 }] as never} initial={ids.slice(0, 4)} onClose={noop} onQueued={noop} />,
  compare: () => <div className="sheet glass viewer-sheet" style={{ width: 920 }}><div className="vs-head"><h2 className="num">Shot S01-03</h2></div><CompareLazy /></div>,
  directionlibrary: () => <DirectionLibrarySheet dir={DIR} onClose={noop} onApplied={noop} />,
  directions: () => <div style={{ maxWidth: 1180, margin: "0 auto", padding: 24 }}><CreativeDirections project={project} onPlanned={noop} onSettings={noop} /></div>,
  looks: () => <LookPicker value={{ style: "claymation" }} director={false} dir={DIR} onCancel={noop} onSave={noop} onRedraw={noop} />,
  lighting: () => <LightingSheet dir={DIR} onClose={noop} />,
  cleanup: () => <CleanupSheet dir={DIR} onClose={noop} onChanged={noop} />,
  modelchoice: () => card(<><h2>Choose your picture model</h2><p className="sub">Choosing one fixes it for the whole project, which keeps your characters looking the same in every picture.</p><ModelChoice dir={DIR} kind="image" /></>, 560),
  compose: () => card(<ComposeTab dir={DIR} shot="S01-01" keys={keys} />, 460),
};
function CompareLazy() {
  const versions = [take("t1", "S01-03", 1), take("t2", "S01-03", 2, { model: "wan/3-0-video", cost: 22 })] as never[];
  return <TakeCompare left={versions[0]} right={versions[1]} src={(v: { output: string | null }) => (v.output ? `${DIR}/${v.output}` : null)} busy={false} locked={false} onUse={noop} onSwap={noop} />;
}

// This journey tests nested viewer overlays too, so keep the real fixed-dialog layout.
if (scene !== "asset-generation") document.body.classList.add("docshot");
const root = createRoot(document.getElementById("root")!);
root.render(scenes[scene] ? scenes[scene]() : <p>Unknown scene: {scene}</p>);

// ---------------------------------------------------------------- scripted steps, then report the size of the page for the screenshot
const press = (text: string) => { const b = [...document.querySelectorAll("button, summary, [role=tab]")].find((e) => (e.textContent ?? "").trim().toLowerCase().startsWith(text.toLowerCase())); (b as HTMLElement | undefined)?.click(); };
setTimeout(() => {
  q.getAll("click").forEach((t, i) => setTimeout(() => press(t), i * 350));                 // one after another, so the screen can update between them
  const css = q.get("clickcss");
  if (css) (document.querySelector(css) as HTMLElement | null)?.click();
  const drag = q.get("drag");
  if (drag) {
    const [x0, y0, x1, y1] = drag.split(",").map(Number);
    const stage = document.querySelector(".hf-stage") as HTMLElement | null;
    if (stage) {
      const r = stage.getBoundingClientRect();
      const ev = (type: string, x: number, y: number) => stage.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: r.left + x * r.width, clientY: r.top + y * r.height, pointerId: 1 }));
      ev("pointerdown", x0, y0);                                                     // spaced out, so the screen can update between them as it does for a real mouse
      setTimeout(() => ev("pointermove", x1, y1), 120);
      setTimeout(() => ev("pointerup", x1, y1), 260);
    }
  }
}, 900);
setTimeout(() => {
  const rootEl = document.getElementById("root")!;
  const sheet = document.querySelector(".sheet") as HTMLElement | null;
  const first = (sheet ?? rootEl.firstElementChild) as HTMLElement | null;
  const w = Math.ceil((first?.getBoundingClientRect().width ?? 1000) + 48);
  const outer = (document.querySelector(".overlay") ?? first) as HTMLElement | null;
  const h = Math.ceil(outer?.getBoundingClientRect().height ?? rootEl.getBoundingClientRect().height);
  document.title = `${w},${h}`;
}, 2600);
