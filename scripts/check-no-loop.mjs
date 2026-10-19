// A screen that keeps asking the engine the same question flashes ("Reading model…" flickering above the Render button, 1.41.0). This opens the Video tab in the screenshot harness, which
// counts the engine's answers (window.__previewCalls), waits, and fails if the count keeps climbing. Needs `npm run dev` on http://localhost:1420 and Edge or Chrome.
//   node scripts/check-no-loop.mjs            (a list of screens)       node scripts/check-no-loop.mjs videotab queue   (just those)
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
const profile = mkdtempSync(join(tmpdir(), "pf-loop-"));
const proc = spawn(exe, ["--headless=new", "--disable-gpu", "--remote-debugging-port=9355", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let code = 1;
try {
  let ws = null;
  for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch("http://127.0.0.1:9355/json/list")).json(); ws = l.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null; } catch { /* starting */ } if (!ws) await sleep(250); }
  const sock = new WebSocket(ws);
  await new Promise((r, j) => { sock.onopen = r; sock.onerror = j; });
  let id = 0; const pend = new Map();
  sock.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const send = (method, params = {}) => new Promise((res) => { const n = ++id; pend.set(n, res); sock.send(JSON.stringify({ id: n, method, params })); });
  const read = async () => (await send("Runtime.evaluate", { expression: "window.__previewCalls ?? 0", returnByValue: true })).result?.result?.value;
  const calls = async () => (await send("Runtime.evaluate", { expression: "JSON.stringify(window.__ipc ?? {})", returnByValue: true })).result?.result?.value ?? "{}";
  await send("Page.enable");
  const scenes = process.argv.slice(2).length ? process.argv.slice(2) : ["videotab", "queue", "stalled", "agents", "exportsheet", "compose", "frameduo", "review", "planbudget", "selectreview", "supervisor", "library", "lighting", "cleanup", "colourmatch"];
  const bad = [];
  for (const sc of scenes) {
    await send("Page.navigate", { url: `${BASE}?scene=${sc === "stalled" ? "queuestalled" : sc}` });
    await sleep(4500);
    const a = JSON.parse(await calls());
    await sleep(5000);
    const b = JSON.parse(await calls());
    const climbing = Object.keys(b).filter((k) => (b[k] ?? 0) - (a[k] ?? 0) > 2 || (b[k] ?? 0) > 20);
    console.log(`${sc.padEnd(14)} ${Object.values(b).reduce((x, y) => x + y, 0)} engine calls${climbing.length ? `   LOOP? ${climbing.map((k) => `${k} ${a[k] ?? 0}→${b[k]}`).join(", ")}` : ""}`);
    if (climbing.length) bad.push(sc);
  }
  console.log(bad.length ? `FAIL: ${bad.join(", ")} keep asking the engine the same question.` : "ok: every screen settles.");
  code = bad.length ? 1 : 0;
  sock.close();
} finally { try { proc.kill(); } catch { /* gone */ } setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch { /* in use */ } }, 800); }
process.exit(code);
