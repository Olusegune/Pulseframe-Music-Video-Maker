// Regenerates the screenshots in docs/img from the app's browser preview (sample data, no engine, nothing is sent anywhere).
//
//   npm run dev                      (in another terminal; the preview must be on http://localhost:1420)
//   node scripts/docshots.mjs        (all screenshots)   or   node scripts/docshots.mjs sound shortcuts   (just those)
//
// It drives Chrome (or Edge) in headless mode over the DevTools protocol, so it needs no extra packages. Each shot below is a name and the clicks
// that get the preview to that screen; add one to cover a new screen, then reference it in docs/GETTING_STARTED.md as ![what it shows](img/name.png).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = process.env.PF_OUT || join(ROOT, "docs", "img");          // PF_OUT=<folder> keeps a run (an audit, say) out of the guide's pictures
const URL = process.env.PF_URL || "http://localhost:1420/?mock";
const PORT = 9333;
const BROWSERS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium",
];

// ---- what each screenshot needs done first (runs inside the page) -------------------------------------------------------------------------------
const wait = (ms) => `await new Promise((r) => setTimeout(r, ${ms}));`;
const click = (sel, text) => `{ const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => ${text ? `e.textContent.trim() === ${JSON.stringify(text)}` : "true"}); if (!el) throw new Error("not found: " + ${JSON.stringify(sel + " " + (text || ""))}); el.click(); } ${wait(700)}`;
const openStudio = `${wait(2500)} { const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent === "Exit Plan"); if (!el) throw new Error("sample project not found"); (el.closest("button") || document.querySelector(".home-continue button") || el).click(); } ${wait(3500)}
  [...document.querySelectorAll("button")].find((b) => b.textContent === "Skip")?.click(); ${wait(500)}`;
const pickShot = (n) => `{ const c = [...document.querySelectorAll(".shot-card")].find((e) => e.textContent.includes(${JSON.stringify(n)})); if (!c) throw new Error("shot not found"); c.click(); } ${wait(1200)}`;
const rail = (label) => `{ const find = () => [...document.querySelectorAll(".rail button")].find((x) => x.textContent.trim().startsWith(${JSON.stringify(label)}));
  let b = find(); const rest = () => new Promise((r) => setTimeout(r, 300));
  if (!b) { document.querySelector(".rail-more-toggle[aria-expanded=false]")?.click(); await rest(); b = find();
    for (const g of document.querySelectorAll(".rail-group > .rail-fold")) { if (b) break; if (g.getAttribute("aria-expanded") !== "true") g.click(); await rest(); b = find(); } }
  if (!b) throw new Error("rail button not found: ${label}"); b.click(); } ${wait(1200)}`;
const home = (text) => `${wait(2500)} { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.trim().includes(${JSON.stringify(text)})); if (!b) throw new Error("not found: ${text}"); b.click(); } ${wait(2500)}`;
const tab = (t) => `${click("[role=tab]", t)}`;
const director = click("button", "Director Mode");          // Compose is a Director Mode tab
// open a closed fold by its heading, wherever in the panel it is
const openFold = (title) => `{ const s = [...document.querySelectorAll("details > summary")].find((x) => x.textContent.trim().startsWith(${JSON.stringify(title)})); if (!s) throw new Error("fold not found: ${title}"); if (!s.parentElement.open) s.click(); } ${wait(700)}`;
// what the Home screen lists: the page asks the engine for it once when it opens, so put a list in front of that question and go to Home again
const stubProjects = (listExpr) => `{ const ti = window.__TAURI_INTERNALS__; const orig = ti.invoke.bind(ti); ti.invoke = async (c, a, o) => c === "list_projects" ? (${listExpr}) : orig(c, a, o); }`;
const SAMPLE_LIST = `(() => { const d = 86400, n = Math.floor(Date.now() / 1000); return [
  { title: "Midnight Drive", dir: "C:\\p\\1", modified: n - 3600, state: "directed", song: "a.wav" },
  { title: "Neon Rain: the lyric video", dir: "C:\\p\\2", modified: n - d, state: "analyzed", song: "b.wav" },
  { title: "Summer Anthem (first draft, with the long title that wraps)", dir: "C:\\p\\3", modified: n - 3 * d, state: "analyzing", song: "c.wav" },
  { title: "Dust and Gold", dir: "C:\\p\\4", modified: n - 5 * d, state: "new", song: "d.wav", onboarding: { stage: "lyrics" } },
  { title: "City Lights: a show", dir: "C:\\p\\5", modified: n - 9 * d, state: "Show · 6 items", song: "" },
  { title: "Slow Dance", dir: "C:\\p\\6", modified: n - 14 * d, state: "directed", song: "f.wav" }]; })()`;
const actionsMenu = `{ const b = [...document.querySelectorAll(".topbar button")].find((x) => x.textContent.trim().startsWith("Actions")); if (!b) throw new Error("no Actions menu"); b.click(); } ${wait(600)}`;
const scrollTo = (sel) => `for (let d = document.querySelector(${JSON.stringify(sel)}).closest("details"); d; d = d.parentElement.closest("details")) d.open = true; ${wait(600)} document.querySelector(${JSON.stringify(sel)}).scrollIntoView({ block: "center" }); ${wait(500)}`;

const standIn = `{ const c = document.createElement("canvas"); c.width = 640; c.height = 640; const g = c.getContext("2d"); g.fillStyle = "#e9e5dd"; g.fillRect(0, 0, 640, 640); g.fillStyle = "#8d8578";
  g.beginPath(); g.arc(320, 170, 70, 0, 7); g.fill(); g.fillRect(240, 250, 160, 200); g.fillRect(250, 450, 55, 160); g.fillRect(335, 450, 55, 160);
  for (const i of document.querySelectorAll("img")) if (!i.naturalWidth) i.src = c.toDataURL(); } ${wait(500)}`;
const approvedPack = `{ const ti = window.__TAURI_INTERNALS__; const orig = ti.invoke.bind(ti); ti.invoke = async (c, a, o) => { const r = await orig(c, a, o); return c === "refgen" && a.action === "pack" && r ? { ...r, sheets: r.sheets.map((s, n) => ({ ...s, panels: s.panels.map((p, k) => n < 2 ? { ...p, status: n === 0 && k < 3 ? "approved" : "generating" } : p) })), master: { n: 1, file: r.pictures[0], use_style: false, use_proportions: false, change: "" } } : r; }; }`;
const usePack = `{ const ti = window.__TAURI_INTERNALS__; const orig = ti.invoke.bind(ti); ti.invoke = async (c, a, o) => { const r = await orig(c, a, o); if (c !== "refgen" || a.action !== "pack" || !r) return r; const f = r.pictures[0];
  return { ...r, master: { n: 1, file: f, use_style: false, use_proportions: false, change: "" }, use: { ready: true, active: false, picks: { identity: f, face: f, figure: f }, options: [{ file: f, label: "Approved master" }] } }; }; }`;
const openRough = `${pickShot("01-04")} ${tab("Shot")} { document.querySelector(".previs").closest("details").querySelector("summary").click(); } ${wait(800)} ${scrollTo(".previs")}`;
// the preview has no video file: a drawn stand-in for a blocked-out shot, so the screenshot shows where the picture goes
const videoPoster = (sel) => `{ const c = document.createElement("canvas"); c.width = 1280; c.height = 720; const g = c.getContext("2d"); g.fillStyle = "#3a3f47"; g.fillRect(0, 0, 1280, 720); g.fillStyle = "#4a505a"; g.fillRect(0, 470, 1280, 250);
  g.strokeStyle = "#6a717d"; for (let x = -640; x <= 1920; x += 160) { g.beginPath(); g.moveTo(640 + (x - 640) * 0.35, 470); g.lineTo(x, 720); g.stroke(); }
  g.fillStyle = "#b9bec7"; for (const [x, s] of [[470, 1], [800, 0.8]]) { g.beginPath(); g.arc(x, 540 - 300 * s, 44 * s, 0, 7); g.fill(); g.fillRect(x - 55 * s, 540 - 250 * s, 110 * s, 250 * s); }
  const v = document.querySelector(${JSON.stringify(sel)}); v.removeAttribute("src"); v.load(); v.poster = c.toDataURL(); v.style.visibility = "visible"; } ${wait(800)}`;

// answer a few engine questions the plain preview cannot: a .pulse's size, the last film, a picture model with 1K/2K/4K
const stubNew = `{ const ti = window.__TAURI_INTERNALS__; const orig = ti.invoke.bind(ti); ti.invoke = async (c, a, o) => {
  if (c === "pack_size") return { full: 6.44e9, slim: 2.46e9, spare_takes: 154, films: 1.36e9 };
  if (c === "editor_export" && a.action === "last") return { path: "C:/Films/Exit Plan - Cinema.mp4", name: "Exit Plan - Cinema.mp4", made_at: Math.floor(Date.now() / 1000) - 3600 };
  if (c === "render_preview" && a.kind === "image") return { manifest: { provider: "fal", model: "fal-ai/nano-banana-pro", title: "Nano Banana Pro", roles: {}, inputs: [{ name: "resolution", type: "string", enum: ["1K", "2K", "4K"], default: "1K" }] }, payload: { resolution: "2K", aspect_ratio: "21:9" }, references: [] };
  return orig(c, a, o); }; }`;

export const SHOTS = {
  "save-pulse": { steps: `${openStudio} ${stubNew} window.dispatchEvent(new CustomEvent("pf-file", { detail: "save_pulse" })); ${wait(1500)}`, clip: ".sheet", alt: "Save as one file: only what the film uses, or everything, with both sizes" },
  "picture-detail": { steps: `${openStudio} ${stubNew} ${pickShot("01-04")} ${tab("Keyframe")} ${wait(1500)} document.querySelector(".fmt-detail").scrollIntoView({ block: "center" }); ${wait(500)}`, clip: ".inspector", alt: "Picture detail: 1K, 2K or 4K beside the keyframe settings" },
  "enhance-advice": { steps: `${openStudio} ${stubNew} ${rail("Export")} ${wait(1500)} { const t = [...document.querySelectorAll("[role=tab]")].find((e) => e.textContent.trim().startsWith('Check')); if (!t) throw new Error("no tab Check"); t.click(); } ${wait(300)} { [...document.querySelectorAll(".sheet summary")].find((x) => x.textContent.includes("Enhancement advice"))?.click(); } ${wait(300)} ${click(".sheet button", "Look at the shots")} ${wait(1500)}`, clip: ".sheet", alt: "Export, Check tab: Enhancement advice lists the shots that are small or soft, the tool and its published price" },
  "ai-governance": { steps: `${openStudio} ${stubNew} window.dispatchEvent(new Event("pf-open-governance")); ${wait(1800)} { [...document.querySelectorAll(".sheet details.gov-part")].slice(2, 3).forEach((d) => { d.open = true; }); } ${wait(300)}`, clip: ".sheet", alt: "AI: what each AI part may do, where this project stands and what they did" },
  "last-film": { steps: `${openStudio} ${stubNew} ${rail("Export")} ${wait(1500)} { const t = [...document.querySelectorAll("[role=tab]")].find((e) => e.textContent.trim().startsWith('Hand off')); if (!t) throw new Error("no tab Hand off"); t.click(); } ${wait(400)}`, clip: ".sheet", alt: "Export, Hand off tab: your last film, with the buttons that send it to an editor" },
  "export-deliver": { steps: `${openStudio} ${stubNew} ${rail("Export")} ${wait(1200)} { const t = [...document.querySelectorAll("[role=tab]")].find((e) => e.textContent.trim().startsWith('Deliver')); if (!t) throw new Error("no tab Deliver"); t.click(); } ${wait(500)} ${click("[role=radio]", "MasterFor editing and keeping: ProRes 422 HQ with lossless sound")} ${wait(500)} document.querySelector(".exp-deliver").scrollIntoView({ block: "center" }); ${wait(400)}`, clip: ".sheet", alt: "Export: quality, sound and where it is going, with Master chosen and what it will make" },
  "art-direction": { steps: `${openStudio} window.dispatchEvent(new KeyboardEvent("keydown", { key: "P", ctrlKey: true, shiftKey: true })); ${wait(500)} { const i = document.querySelector(".palette input"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "Art style"); i.dispatchEvent(new Event("input", { bubbles: true })); } ${wait(400)} document.querySelector(".palette input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); ${wait(1500)} ${click(".fl-mode", "AnimeDrawn Japanese-style animation. Every picture and video prompt starts in the look you pick.")} ${wait(500)}`, clip: ".fl", alt: "Art style: what kind of video is it. Anime is chosen, with a sample drawing and the words of the look" },
  "animation-feel": { steps: `${openStudio} window.dispatchEvent(new KeyboardEvent("keydown", { key: "P", ctrlKey: true, shiftKey: true })); ${wait(500)} { const i = document.querySelector(".palette input"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "Art style"); i.dispatchEvent(new Event("input", { bubbles: true })); } ${wait(400)} document.querySelector(".palette input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); ${wait(1500)} { const sel = document.querySelector(".af select"); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(sel, "Bouncy"); sel.dispatchEvent(new Event("change", { bubbles: true })); } ${wait(500)} document.querySelector(".af").scrollIntoView({ block: "center" }); ${wait(400)}`, clip: ".af", alt: "How does it move: the Bouncy personality chosen, with its drawings on twos and each setting open to change on its own" },
  "pose-picture": { steps: `${openStudio} ${click("button", "Director Mode")} ${pickShot("01-04")} ${tab("Shot")} ${openFold("Pictures used in this shot")}`, clip: "details:has(.shotrefs)", alt: "A shot's Pictures used in this shot fold, with the optional pose picture button" },
  "visual-dna": { steps: `${openStudio} window.dispatchEvent(new KeyboardEvent("keydown", { key: "P", ctrlKey: true, shiftKey: true })); ${wait(500)} { const i = document.querySelector(".palette input"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "Art style"); i.dispatchEvent(new Event("input", { bubbles: true })); } ${wait(400)} document.querySelector(".palette input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); ${wait(1500)}`, clip: ".sheet", alt: "Art style with Visual DNA: what is set, what is missing, and who and what the film is made of" },
  "video-director": { steps: `${openStudio} window.dispatchEvent(new KeyboardEvent("keydown", { key: "P", ctrlKey: true, shiftKey: true })); ${wait(500)} { const i = document.querySelector(".palette input"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "Model plans"); i.dispatchEvent(new Event("input", { bubbles: true })); } ${wait(400)} document.querySelector(".palette input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); ${wait(1800)}`, clip: ".sheet", alt: "Model plans with the Video Director: which shots the model in use leaves something out of, and a better fit that is never switched for you" },
  "reference-pack": { steps: `${openStudio} ${rail("Assets")} ${tab("Reference pack")} ${wait(1200)} ${standIn} ${scrollTo(".pack h4")} document.querySelector(".pack").scrollIntoView({ block: "start" }); ${wait(500)}`, alt: "The Reference pack tab: choosing and approving the master picture" },
  "use-in-shots": { steps: `${openStudio} ${usePack} ${rail("Assets")} ${tab("Reference pack")} ${wait(1200)} ${standIn} ${scrollTo(".pack-use")}`, clip: ".pack-use", alt: "Use in shots: the identity, face and full-length pictures shots will be given" },
  "reference-pack-sheets": { steps: `${openStudio} ${approvedPack} ${rail("Assets")} ${tab("Reference pack")} ${wait(1200)}  document.querySelector(".pack").scrollIntoView({ block: "start" }); ${wait(500)}`, alt: "The five sheets with their panels" },
  "rough-animation": { steps: `${openStudio} ${openRough} ${videoPoster(".previs video")} document.querySelector(".previs").scrollIntoView({ block: "start" }); ${wait(500)}`, clip: ".inspector", alt: "A shot's Rough animation section with a version attached" },
  "rough-route": { steps: `${openStudio} ${openRough} ${scrollTo(".pv-route")}`, clip: ".inspector", alt: "Choosing what a render is sent of the rough animation" },
  "rough-rehearsal": { steps: `${openStudio} ${openRough} { const b = [...document.querySelectorAll(".previs button")].find((x) => x.textContent === "Rehearse with the song"); b.click(); } ${wait(1200)} ${videoPoster(".pv-stage video")}`, clip: ".pv-rehearse", alt: "Rehearsing a rough animation with the song" },
  home: { steps: `${openStudio} ${stubProjects("[]")} ${rail("Home")} ${wait(1500)}`, alt: "The Home screen on a first visit: drop a song, or choose Create from song or New project" },
  "home-returning": { steps: `${openStudio} ${stubProjects(SAMPLE_LIST)} ${rail("Home")} ${wait(1500)}`, alt: "The Home screen with projects: carry on with the last one, start something new, or open an earlier one" },
  actions: { steps: `${openStudio} ${actionsMenu}`, clip: ".topbar, .menu.tb-actions", alt: "The Studio's Actions menu" },
  "changed-pictures": { steps: `${openStudio} { const ti = window.__TAURI_INTERNALS__; const orig = ti.invoke.bind(ti); ti.invoke = async (c, a, o) => { const r = await orig(c, a, o); return c === "library" && a.action === "library" && r ? { ...r, behind: { [r.items[0].id]: ["S01-01", "S01-02", "S02-01"], [r.items[1].id]: ["S01-02"] } } : r; }; } ${rail("Changed pictures")} ${wait(900)}`, clip: ".sheet", alt: "Changed pictures: each reference with a newer picture, and the shots still holding the earlier one" },
  "rail-more": { steps: `${openStudio} document.querySelector(".rail-more-toggle").click(); ${wait(500)} [...document.querySelectorAll(".rail-fold")].find((e) => e.textContent.includes("Finish")).click(); ${wait(600)}`, alt: "The left rail with the Finish tools open beside it" },
  project: { steps: `${openStudio} { document.querySelector('[aria-label="Hide the timeline"]').click(); } ${wait(900)}`, clip: ".inspector", alt: "The Project panel: a summary, the materials checklist, the look, and folded sections" },
  "inspector-shot": { steps: `${openStudio} ${click("button", "Director Mode")} ${pickShot("01-04")} ${tab("Shot")}`, clip: ".inspector", alt: "A shot's four tabs: Shot, Keyframe, Compose and Video" },
  "reference-pictures": { steps: `${openStudio} ${scrollTo(".ref-grid")} for (const s of document.querySelectorAll(".ref-tile > .dim")) s.replaceWith(Object.assign(document.createElement("img"), { alt: "" })); ${standIn}`, clip: ".inspector", alt: "The reference pictures in the Project panel, which can be folded away" },
  "model-picker": { steps: `${openStudio} ${pickShot("01-04")} ${tab("Video")} ${click("button", "Director Mode")} ${wait(800)} ${click('.inspector .mp-current[aria-label^="Model:"]')} document.querySelector('.inspector .mp-current[aria-label^="Model:"]').scrollIntoView({ block: "start" }); ${wait(600)}`, clip: ".inspector", alt: "The model picker open: search, recommended models and the takes video mark" },
  "compare-models": { steps: `${openStudio} ${pickShot("01-04")} ${tab("Video")} ${click("button", "Compare models…")} ${click('.mc-sheet .mp-current')} ${click('.mc-sheet [title="bytedance/seedance-2.0/reference-to-video"]')} ${wait(1200)}`, clip: ".mc-sheet", alt: "Compare models: each model's price and the total, before anything is sent" },
  studio: { steps: `${openStudio} ${pickShot("01-04")}`, alt: "The Studio: player, shots on the song's timeline, and the inspector" },
  shortcuts: { steps: `${openStudio} window.dispatchEvent(new KeyboardEvent("keydown", { key: "?", shiftKey: true })); ${wait(700)}`, alt: "The keyboard shortcuts list (press ?)" },
  // screens that are not in the guide yet; used by the audit (PF_OUT=... node scripts/docshots.mjs export review ...)
  export: { steps: `${openStudio} ${rail("Export")}`, alt: "The Export sheet" },
  review: { steps: `${openStudio} ${rail("Review")}`, alt: "Production review" },
  settings: { steps: `${openStudio} ${rail("Settings")}`, clip: ".sheet", alt: "Settings, Accounts tab: how many keys you need, and the keys grouped by what they are for" },
  "settings-computer": { steps: `${openStudio} ${rail("Settings")} ${tab("This computer")} ${wait(900)}`, clip: ".sheet", alt: "Settings, This computer tab: interface size, ComfyUI and the models on this computer" },
  assets: { steps: `${openStudio} ${rail("Assets")} ${wait(900)}`, alt: "The Asset studio: assets on the left, the chosen one's pictures and versions, and the shots that use it" },
  library: { steps: `${openStudio} ${rail("Assets")} ${click("button", "Open the library…")}`, alt: "The reference library" },
  libraryedit: { steps: `${openStudio} ${rail("Assets")} ${click("button", "Open the library…")} ${wait(900)} { [...document.querySelectorAll(".lib-item")].find((e) => e.textContent.includes("Night train")).querySelector(".lib-actions button").click(); } ${wait(700)}`, clip: ".sheet", alt: "Editing a reference in place: its name, kind, notes and pictures, with Replace picture and Remove on the card" },
  supervisor: { steps: `${openStudio} ${rail("Supervisor")}`, alt: "The Supervisor" },
  acting: { steps: `${openStudio} ${rail("Acting")}`, alt: "Acting" },
  continuity: { steps: `${openStudio} ${rail("Continuity")}`, alt: "Continuity" },
  colour: { steps: `${openStudio} ${rail("Colour")}`, alt: "Colour match" },
  clean: { steps: `${openStudio} ${rail("Clean")}`, alt: "Clean up" },
  directions: { steps: `${openStudio} ${rail("Directions")}`, alt: "Directions" },
  select: { steps: `${openStudio} ${actionsMenu} { const b = [...document.querySelectorAll(".tb-actions [role=menuitem]")].find((x) => x.textContent.includes("Select & review")); if (!b) throw new Error("no Select & review item"); b.click(); } ${wait(900)}`, alt: "Select and review" },
  wizard: { steps: home("New project"), alt: "The new-project wizard" },
  produce: { steps: home("Create from song"), alt: "Create from song" },
  show: { steps: home("New show"), alt: "New show" },
  makesong: { steps: home("Make a song"), alt: "Make a song" },
  docs: { steps: home("Documentation"), alt: "The in-app documentation" },
  ladder: { steps: `${openStudio} ${pickShot("01-04")} ${tab("Video")} document.querySelector("details.upgrade > summary").click(); ${wait(500)} ${scrollTo("details.upgrade")} { const b = [...document.querySelectorAll(".up-list button")].find((x) => x.textContent.includes("Kling")); if (!b) throw new Error("ladder row not found"); b.click(); } ${wait(900)}`, clip: "details.upgrade", alt: "The Quality ladder: prices per typical 5-second shot, and the price of this shot for the model picked" },
  shotacting: { steps: `${openStudio} ${pickShot("01-04")} ${tab("Shot")} ${scrollTo(".perf-dance-label")}`, clip: "section.panel:has(.perf-dance-label)", alt: "A shot's Acting panel: acting style, and dance direction for this shot" },
  beats: { steps: `${openStudio} ${pickShot("01-04")} ${tab("Shot")} ${scrollTo(".beats-panel")}`, clip: ".beats-panel", alt: "A shot's acting beats: what the person does, moment by moment" },
  arcs: { steps: `${openStudio} ${rail("Acting")} ${wait(600)} { const h = [...document.querySelectorAll(".perf-sheet summary, .perf-sheet button")].find((x) => x.textContent.includes("Emotional arc")); if (!h) throw new Error("no arc fold"); h.click(); } ${wait(900)} { const d = document.querySelector(".arc-char"); if (d) d.open = true; document.querySelector(".arc-view").scrollIntoView({ block: "center" }); } ${wait(500)}`, clip: ".perf-sheet", alt: "The Acting sheet: emotional arcs across the song, and signature gestures" },
  directionlib: { steps: `${openStudio} window.dispatchEvent(new Event("pf-open-directions")); ${wait(1800)}`, clip: ".sheet", alt: "The Direction library: each tradition has a picture, a summary, its palette and why it fits the song" },
  rendering: { steps: `${openStudio} window.dispatchEvent(new Event("pf-open-rendering")); ${wait(1400)} { const c = [...document.querySelectorAll(".rs-card")].find((x) => x.textContent.includes("Spectral Glass")); if (!c) throw new Error("no card"); c.click(); } ${wait(900)}`, clip: ".rs-sheet", alt: "Rendering and Shading: fourteen looks for light and surfaces, each with a picture and its name, a strength slider, lock and your own saved looks. It is off until you pick one" },
  queue: { steps: `${openStudio} { const b = document.querySelector(".queue-chip"); if (!b) throw new Error("no queue chip"); b.click(); } ${wait(900)}`, clip: ".queue-sheet", alt: "The render queue: what is rendering, how far along, what is waiting, and what failed" },
  reviewbanner: { steps: `${openStudio} { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim().startsWith("Review")); if (!b) throw new Error("no Review button"); b.click(); } ${wait(1200)}`, clip: ".review-sheet", alt: "Review with new versions ready: swap them in one at a time or all at once, with the check result for each" },
  extend: { steps: `${openStudio} ${pickShot("01-04")} ${tab("Video")} ${openFold("More for this shot")} ${scrollTo(".extend-card")} ${click(".extend-card button.btn.small")}`, clip: ".extend-card", alt: "Extend this take: what is missing, what extending does, the price first, and advice to set an end frame for a transformation" },
  compose: { steps: `${openStudio} ${director} ${pickShot("01-04")} { const b = document.querySelector('[role=tab][data-tab="frames"]'); if (!b) throw new Error("no compose tab"); b.click(); } ${wait(900)} { const m = [...document.querySelectorAll(".cp-modes button")].find((x) => x.textContent.includes("Motion")); if (!m) throw new Error("no motion mode"); m.click(); } ${wait(1200)}`, clip: ".inspector-body", alt: "Compose, Motion: a video of the movement and a picture of your character, with the model, direction and quality choices" },
  frames: { steps: `${openStudio} ${director} ${pickShot("01-04")} { const b = document.querySelector('[role=tab][data-tab="frames"]'); if (!b) throw new Error("no frames tab"); b.click(); } ${wait(1500)}`, clip: ".inspector-body", alt: "Compose, Start to End: two big slots, drop a picture from Midjourney on either side, then render start to end" },
  lighting: { steps: `${openStudio} ${rail("Lighting")} ${wait(1200)}`, clip: ".lighting-sheet", alt: "Light the story: the mood read in every shot and the light planned for it, with a strip of the whole film, apply and undo" },
  comfyinstall: { query: "nocomfy", steps: `${openStudio} ${rail("Settings")} ${tab("This computer")} ${wait(600)} { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Install it for me")); if (!b) throw new Error("no install link"); b.click(); } ${wait(900)} ${scrollTo(".comfy-install")}`, clip: ".comfy-install", alt: "One-click ComfyUI: what is installed, from where, how big, where, and how to remove it, before anything is downloaded" },
  prompt: { steps: `${openStudio} ${director} ${pickShot("01-04")} { const b = document.querySelector('[role=tab][data-tab="frames"]'); b.click(); } ${wait(900)} { const m = [...document.querySelectorAll(".pp-choice button")].find((x) => x.textContent.includes("I'll write")); if (!m) throw new Error("no prompt choice"); m.click(); } ${wait(500)} { const h = [...document.querySelectorAll(".pp-tools button")].find((x) => x.textContent.includes("Write it for me")); h.click(); } ${wait(400)} { const ta = document.querySelector("#pp-intent"); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set; set.call(ta, "little Sege is hugging older Sege, then a bright light comes out of older Sege's chest and little Sege disappears"); ta.dispatchEvent(new Event("input", { bubbles: true })); } ${wait(300)} { [...document.querySelectorAll(".pp-helper button")].find((x) => x.textContent.includes("Write the prompt")).click(); } ${wait(1500)} { const s = document.querySelector(".pp-sent summary"); s.click(); } ${wait(1200)} ${scrollTo("#pp-intent")}`, clip: ".inspector-body", alt: "The prompt for a take: write it yourself, get it written from plain words, use a recipe, see what could go wrong, and see exactly what will be sent" },
  motionlibrary: { steps: `${openStudio} ${director} ${pickShot("01-04")} { document.querySelector('[role=tab][data-tab="frames"]').click(); } ${wait(900)} { [...document.querySelectorAll(".cp-modes button")].find((x) => x.textContent.includes("Motion")).click(); } ${wait(1000)} ${wait(900)} { const l = document.querySelector(".cp-lib"); if (!l.open) l.querySelector("summary").click(); } ${wait(700)} ${scrollTo(".cp-lib")}`, clip: ".inspector-body", alt: "The motion library: saved motions with a picture, a name and a length, used on any shot of any project" },
  notimeline: { steps: `${openStudio} { document.querySelector('[aria-label="Hide the timeline"]').click(); } ${wait(900)}`, alt: "The timeline put away: the video gets the room, and a thin bar brings the timeline back (Ctrl+J)" },
  localai: { steps: `${openStudio} ${rail("Settings")} ${tab("This computer")} ${wait(900)} ${scrollTo(".local-models")}`, clip: ".local-models", alt: "Models on this computer: what your hardware can run, a fit mark on every model, and one-press tests" },
  openrouter: { steps: `${openStudio} ${rail("Settings")} ${tab("AI brain")} ${wait(600)} { const r = [...document.querySelectorAll("[role=radio]")].find((x) => x.textContent.includes("OpenRouter")); if (!r) throw new Error("no OpenRouter choice"); r.click(); } ${wait(500)} { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Find models and prices")); if (!b) throw new Error("no find button"); b.click(); } ${wait(900)} ${scrollTo(".brain-panel")}`, clip: ".brain-panel", alt: "OpenRouter as the AI brain: models with their prices, and what a whole plan costs" },
  "keyframe-compare": { steps: `${openStudio} ${stubNew} ${pickShot("01-04")} ${tab("Keyframe")} ${wait(1500)} { const o = [...document.querySelectorAll('.kf-strip [role=option]')].find((x) => x.getAttribute("aria-selected") !== "true" && !x.disabled); if (!o) throw new Error("no second version"); o.click(); } ${wait(500)} { const b = [...document.querySelectorAll(".kf-hero-actions button")].find((x) => x.textContent.includes("Compare")); if (!b) throw new Error("no compare button"); b.click(); } ${wait(600)}`, clip: ".kf-panel", alt: "Keyframe compare: slide between the keyframe in use and another version, and re-render in another look" },
  upscale: { steps: `${openStudio} window.dispatchEvent(new CustomEvent("pf-open-upscale", { detail: { kind: "keyframe", shot: "S01-04" } })); ${wait(1200)}`, clip: ".up-sheet", alt: "Upscale a keyframe: Topaz or Recraft, 2x or 4x" },
  lanes: { steps: `${openStudio} ${pickShot("01-04")} ${wait(800)}`, clip: ".timeline", alt: "Layers as lanes above the shots on the timeline, with a handle at every cut for its transition" },
  transitions: { steps: `${openStudio} ${wait(800)} { const h = [...document.querySelectorAll(".tr-handle.set")][1]; if (!h) throw new Error("no transition handle"); h.click(); } ${wait(700)}`, clip: ".tr-pop", alt: "Choosing a transition for a cut, and how long it takes" },
  tour: { steps: `${wait(2500)} { const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent === "Exit Plan"); if (!el) throw new Error("sample project not found"); (el.closest("button") || document.querySelector(".home-continue button") || el).click(); } ${wait(3500)}`, alt: "The welcome card on the first visit to the Studio" },
  palette: { steps: `${openStudio} window.dispatchEvent(new KeyboardEvent("keydown", { key: "P", ctrlKey: true, shiftKey: true })); ${wait(500)} { const i = document.querySelector(".palette input"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "lay"); i.dispatchEvent(new Event("input", { bubbles: true })); } ${wait(500)}`, alt: "The command palette (Ctrl+Shift+P), searching for an action" },
  layers: { steps: `${openStudio} ${rail("Layers")}`, alt: "The Layers panel with a text layer and a line" },
  sound: { steps: `${openStudio} ${pickShot("01-04")} ${tab("Video")} ${openFold("Sound")} ${scrollTo(".shot-sound")} ${click(".shot-sound input[type=checkbox]:not(:checked)")}`, clip: ".inspector, aside.inspector, .shot-sound", alt: "The Sound section of a take: the song and the model's own sound as layers" },
  "sound-split": { steps: `${openStudio} ${pickShot("01-04")} ${tab("Video")} ${openFold("Sound")} ${scrollTo(".shot-sound")} ${click(".shot-sound button", "Split voices from effects")}`, clip: ".shot-sound", alt: "After Split: voices and sound effects as separate layers" },
};

// ---- a very small DevTools client ---------------------------------------------------------------------------------------------------------------
export async function connect(port) {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return new Promise((res, rej) => {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        let id = 0; const pending = new Map();
        ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const { ok, bad } = pending.get(d.id); pending.delete(d.id); d.error ? bad(new Error(d.error.message)) : ok(d.result); } };
        ws.onerror = rej;
        ws.onopen = () => res({ send: (method, params = {}) => new Promise((ok, bad) => { const n = ++id; pending.set(n, { ok, bad }); ws.send(JSON.stringify({ id: n, method, params })); }), close: () => ws.close() });
      });
    } catch { /* the browser is still starting */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Could not reach the browser's debugging port.");
}

async function main() {
  const want = process.argv.slice(2);
  const names = want.length ? want : Object.keys(SHOTS);
  for (const n of names) if (!SHOTS[n]) throw new Error(`No screenshot called "${n}". Known: ${Object.keys(SHOTS).join(", ")}`);
  try { await fetch(URL.split("?")[0]); } catch { throw new Error(`The preview is not running at ${URL.split("?")[0]}. Start it with: npm run dev`); }
  const exe = process.env.PF_BROWSER || BROWSERS.find(existsSync);
  if (!exe) throw new Error("No Chrome or Edge found. Set PF_BROWSER to its path.");
  mkdirSync(OUT, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "pf-docshots-"));
  const proc = spawn(exe, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--hide-scrollbars", "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });
  try {
    const cdp = await connect(PORT);
    await cdp.send("Page.enable");
    for (const name of names) {
      const s = SHOTS[name];
      // a fresh page each time: the sample project, its welcome tour and the in-memory sound layers all start from scratch
      const vh = s.viewport?.[1] ?? 900;       // a screen taller than the window (the whole Project panel, say) says so
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: vh, deviceScaleFactor: 2, mobile: false });
      await cdp.send("Storage.clearDataForOrigin", { origin: new globalThis.URL(URL).origin, storageTypes: "local_storage" });   // one picture's choices (mode, folds, tools) must not follow into the next
      await cdp.send("Page.navigate", { url: s.query ? `${URL}&${s.query}` : URL });
      await new Promise((r) => setTimeout(r, 1500));
      const hook = "window.__errs = []; { const oe = console.error; console.error = (...a) => { window.__errs.push(a.map(String).join(' ').slice(0, 300)); oe(...a); }; window.addEventListener('error', (e) => window.__errs.push(String(e.message))); }";
      const r = await cdp.send("Runtime.evaluate", { expression: `(async () => { ${hook} ${s.steps} return true; })()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(`${name}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
      let clip;
      if (s.clip) {
        const box = await cdp.send("Runtime.evaluate", { returnByValue: true, expression: `(() => { const sels = ${JSON.stringify(s.clip.split(", "))}; const el = sels.map((q) => document.querySelector(q)).find(Boolean); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; })()` });
        const b = box.result.value;
        if (b) { const pad = 12; clip = { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: Math.min(1440, b.width + pad * 2), height: Math.min(vh, b.height + pad * 2), scale: 1 }; }
      }
      const shot = await cdp.send("Page.captureScreenshot", { format: "png", ...(clip ? { clip } : {}) });
      writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
      const errs = (await cdp.send("Runtime.evaluate", { expression: "window.__errs", returnByValue: true })).result.value || [];
      for (const e of errs.slice(0, 3)) console.log(`  ! ${name}: the page logged an error: ${e.split(/\r?\n/)[0]}`);
      console.log(`wrote docs/img/${name}.png  (${s.alt})`);
    }
    cdp.close();
  } finally {
    proc.kill();
    setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch { /* still in use: the temp folder is cleaned up later */ } }, 1500);
  }
}

// run directly, not when another script imports the helpers above
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e.message); process.exit(1); });
