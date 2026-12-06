// A UI audit of every screen in the screenshot harness, at a wide and a narrow width: what overflows or is clipped, what a screen reader could not name, pictures without a description,
// duplicate ids, tiny click targets, tiny text and low contrast. It reports; it does not fix. Needs `npm run dev` on http://localhost:1420 and Edge or Chrome.
//   node scripts/audit-ui.mjs                (every scene, both widths)       node scripts/audit-ui.mjs compose queue   (just those)
//   PF_STRICT=1 node scripts/audit-ui.mjs    exits 1 when anything but contrast and tiny targets is found
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BROWSERS = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"];
const exe = BROWSERS.find(existsSync);
if (!exe) { console.error("No Edge or Chrome found."); process.exit(2); }
const BASE = process.env.PF_URL || "http://localhost:1420/docshots.html";
try { await fetch(BASE); } catch { console.error(`The preview isn't running on ${BASE}. Start it with: npm run dev`); process.exit(2); }

const ALL = ["review", "queue", "queuestalled", "retry", "keyframetools", "handfix", "planbudget", "selectreview", "compare", "directionlibrary", "directions", "looks", "lighting", "cleanup",
  "modelchoice", "performancedirector", "shotsummary", "presets", "presetsbrowse", "colourstudio", "editcuts", "motion", "makefilm", "makefilmrun", "makefilmstopped", "library", "supervisor", "acting", "layers", "layerlanes", "colourmatch", "compose", "agents", "checkup", "dancestudio", "voices", "newmodels", "integrity", "direction", "stylebible", "instruments", "advisor", "exportsheet", "frameduo", "videotab", "volume", "proportions"];
const scenes = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const WIDTHS = [1000, 560];       // the window is never narrower than 1100 px; 560 is about the width of the side panel a screen has to fit in

// runs inside the page
const AUDIT = `(() => {
  const out = { overflow: [], clipped: [], unnamed: [], noalt: [], dupid: [], tiny: [], smalltext: [], contrast: [] };
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0"; };
  const desc = (e) => { const t = (e.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 36); return e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\\s+/).slice(0, 2).join(".") : "") + (t ? ' "' + t + '"' : ""); };
  const root = document.querySelector(".sheet") || document.getElementById("root");
  const rr = root.getBoundingClientRect();
  const scrollable = (e) => { for (let p = e; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); if (/(auto|scroll)/.test(o.overflowX) && p.scrollWidth > p.clientWidth) return true; } return false; };
  const bg = (e) => { for (let p = e; p; p = p.parentElement) { if (getComputedStyle(p).backgroundImage !== "none") return null; const c = getComputedStyle(p).backgroundColor; const m = c.match(/rgba?\\(([^)]+)\\)/); if (m) { const v = m[1].split(",").map(Number); if ((v[3] ?? 1) > 0.5) return v; } } return [10, 12, 16]; };
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const ids = {};
  for (const e of root.querySelectorAll("*")) {
    if (e.id) ids[e.id] = (ids[e.id] || 0) + 1;
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    if (r.right > rr.right + 2 && !scrollable(e) && !e.closest("pre, [role=progressbar], .lane-bar, .lane-edge") && r.width < rr.width * 1.5) out.overflow.push(desc(e) + " by " + Math.round(r.right - rr.right) + "px");
    if (/(hidden|clip)/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 2 && cs.textOverflow !== "ellipsis" && e.children.length === 0 && (e.textContent || "").trim().length > 3) out.clipped.push(desc(e));
    if (/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !(e.tagName === "INPUT" && /hidden/.test(e.type))) {
      const name = (e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.getAttribute("title") || (e.labels && e.labels.length) || (e.textContent || "").trim() || e.getAttribute("placeholder") || (e.tagName === "A" && e.querySelector("img[alt]")));
      if (!name) out.unnamed.push(desc(e));
      if ((r.width < 20 || r.height < 20) && e.tagName !== "A" && !e.classList.contains("link") && e.type !== "range" && e.type !== "checkbox" && e.type !== "radio") out.tiny.push(desc(e) + " " + Math.round(r.width) + "x" + Math.round(r.height));
    }
    if (e.tagName === "IMG" && !e.hasAttribute("alt")) out.noalt.push(desc(e));
    if (e.children.length === 0 && (e.textContent || "").trim().length > 1) {
      const fs = parseFloat(cs.fontSize);
      if (fs < 11) out.smalltext.push(desc(e) + " " + fs + "px");
      const col = cs.color.match(/rgba?\\(([^)]+)\\)/); if (col) { const c = col[1].split(",").map(Number); const back = bg(e); const k = back ? ratio(c.slice(0, 3), back) : 21; if (k < 3 && (c[3] ?? 1) > 0.4) out.contrast.push(desc(e) + " " + k.toFixed(1) + ":1"); }
    }
  }
  out.dupid = Object.keys(ids).filter((k) => ids[k] > 1);
  return JSON.stringify(out);
})()`;

const profile = mkdtempSync(join(tmpdir(), "pf-audit-"));
const proc = spawn(exe, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=9366", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let code = 0;
try {
  let ws = null;
  for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch("http://127.0.0.1:9366/json/list")).json(); ws = l.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null; } catch { /* starting */ } if (!ws) await sleep(250); }
  const sock = new WebSocket(ws);
  await new Promise((r, j) => { sock.onopen = r; sock.onerror = j; });
  let id = 0; const pend = new Map();
  sock.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const send = (method, params = {}) => new Promise((res) => { const n = ++id; pend.set(n, res); sock.send(JSON.stringify({ id: n, method, params })); });
  await send("Page.enable");
  const totals = {};
  const report = [];
  for (const sc of scenes) for (const w of WIDTHS) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: 2400, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: `${BASE}?scene=${sc}` });
    await sleep(3200);
    const v = (await send("Runtime.evaluate", { expression: AUDIT, returnByValue: true })).result?.result?.value;
    if (!v) { report.push(`${sc} @${w}: could not audit`); continue; }
    const r = JSON.parse(v);
    for (const [k, list] of Object.entries(r)) {
      if (!list.length) continue;
      totals[k] = (totals[k] || 0) + list.length;
      report.push(`${sc.padEnd(15)} @${String(w).padEnd(4)} ${k.padEnd(9)} ${list.length}  e.g. ${list.slice(0, 3).join("  |  ")}`);
    }
  }
  console.log(report.join("\n") || "nothing found");
  console.log("\ntotals:", JSON.stringify(totals));
  const hard = ["overflow", "clipped", "unnamed", "noalt", "dupid"].reduce((n, k) => n + (totals[k] || 0), 0);
  if (process.env.PF_STRICT && hard) code = 1;
  sock.close();
} finally { try { proc.kill(); } catch { /* gone */ } setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch { /* in use */ } }, 800); }
process.exit(code);
