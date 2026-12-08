// Screen responsiveness with a large shot list, on the browser preview (a stand-in backend, so it measures drawing only, not the engine).
//   npm run dev            (in another window, port 1420)
//   node scripts/stress_ui.mjs [50 200 600]
import { chromium } from "@playwright/test";

const sizes = process.argv.slice(2).map(Number).filter(Boolean);
const browser = await chromium.launch({ channel: "chrome" });

for (const size of sizes.length ? sizes : [50, 200, 600]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:1420/?mock");
  await page.locator(".home").waitFor();
  await page.evaluate((n) => {
    const ti = window.__TAURI_INTERNALS__;
    const orig = ti.invoke.bind(ti);
    const grow = (shots) => Array.from({ length: n }, (_, i) => ({ ...shots[i % shots.length], id: `S${String(Math.floor(i / 10) + 1).padStart(2, "0")}-${String((i % 10) + 1).padStart(2, "0")}`, start: i * 3, end: i * 3 + 3, scene: Math.floor(i / 10) + 1 }));
    const plan = (p) => {
      if (!p?.scenes?.length) return p;
      const all = grow(p.scenes.flatMap((s) => s.shots));
      const scenes = [];
      for (let k = 0; k * 10 < all.length; k++) scenes.push({ ...p.scenes[0], number: k + 1, start: k * 30, end: k * 30 + 30, shots: all.slice(k * 10, k * 10 + 10) });
      return { ...p, scenes };
    };
    ti.invoke = async (c, a, o) => {
      const r = await orig(c, a, o);
      if (c === "library" && a.action === "storyboard") return { ...r, shots: grow(r.shots) };
      if (c === "load_project") {
        return { ...r, production: plan(r.production), directed: plan(r.directed), song_map: { ...r.song_map, duration: n * 3 } };
      }
      return r;
    };
  }, size);
  let t = Date.now();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator(".shot-card").first().waitFor();
  const open = Date.now() - t;
  const skip = page.getByRole("button", { name: "Skip", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  const cards = await page.locator(".shot-card").count();
  const select = [];
  for (const i of [1, Math.floor(cards / 2), cards - 1, 2, 0]) {
    t = Date.now();
    await page.locator(".shot-card").nth(i).click();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    select.push(Date.now() - t);
  }
  t = Date.now();
  await page.locator(".rail").getByRole("button", { name: /^Assets/ }).click();
  await page.locator(".as-body").waitFor();
  const assets = Date.now() - t;
  const heap = () => page.evaluate(() => performance.memory?.usedJSHeapSize / 1e6);
  await page.keyboard.press("Escape");
  const before = await heap();
  for (let i = 0; i < 8; i++) {
    await page.locator(".rail").getByRole("button", { name: "Home" }).click();
    await page.locator(".home").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.locator(".shot-card").first().waitFor();
  }
  const after = await heap();
  select.sort((a, b) => a - b);
  console.log(`${size} shots: ${cards} cards, open ${open} ms, select shot median ${select[2]} ms / worst ${select[4]} ms, Assets ${assets} ms, heap ${before.toFixed(0)} -> ${after.toFixed(0)} MB after 8 reopens, page errors ${errors.length}${errors.length ? ": " + errors[0] : ""}`);
  await page.close();
}
await browser.close();
