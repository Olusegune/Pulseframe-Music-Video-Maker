import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const html = readFileSync("public/splash.html", "utf8");
const rust = readFileSync("src-tauri/src/lib.rs", "utf8");
const caps = readFileSync("src-tauri/capabilities/default.json", "utf8");

describe("the splash screen", () => {
  it("stays long enough to read: at least four seconds in the app", () => {
    const ms = Number(rust.match(/const SPLASH_MIN: std::time::Duration = std::time::Duration::from_millis\((\d+)\)/)![1]);
    expect(ms).toBeGreaterThanOrEqual(4000);
  });

  it("has a close button and a button for the guide, both named for screen readers and softly rounded like the rest", () => {
    expect(html).toContain('id="x" type="button" aria-label="Close this and open the app"');
    expect(html).toContain('id="guide" type="button"');
    expect(html).toContain("Open the guide");
    expect(html).toMatch(/\.x, \.guide \{[^}]*border-radius: 6px/);
  });

  it("asks the app to close it, with or without opening the guide, and Escape closes it too", () => {
    expect(html).toContain('invoke("splash_close", { guide: !!guide })');
    expect(html).toContain('closeSplash(false)');
    expect(html).toContain('closeSplash(true)');
    expect(html).toContain('e.key === "Escape"');
  });

  it("does nothing if it is opened outside the app (no app to ask)", () => {
    expect(html).toMatch(/try \{ window\.__TAURI_INTERNALS__\.invoke\([^)]*\); \} catch \(e\) \{\}/);
  });

  it("the app lets the splash window ask, and has the command that closes it", () => {
    expect(caps).toContain('"splashscreen"');
    expect(rust).toContain("fn splash_close(");
    expect(rust).toMatch(/generate_handler!\[[^\]]*splash_close/);
  });

  it("closing it early waits for the main window rather than leaving nothing on screen", () => {
    expect(rust).toContain("while started.elapsed() < SPLASH_MIN && !SPLASH_SKIP.load(Ordering::Relaxed)");
    expect(rust).toContain("OPEN_GUIDE.swap(false, Ordering::Relaxed)");
  });

  it("the guide button opens the same documentation as the Help menu (the menu event the window already handles)", () => {
    const app = readFileSync("src/App.tsx", "utf8");
    expect(app).toContain('case "help": setHelp(true)');
    expect(rust.match(/app\.emit\("menu", "help"\)/g)!.length).toBe(2);                    // after the window is drawn, and when the splash is closed late
    expect(rust).not.toContain('app.emit("menu", "docs")');
  });

  it("respects reduced motion: the progress bar does not glide", () => {
    expect(html).toMatch(/prefers-reduced-motion: reduce\) \{ \.fill \{ transition: none/);
  });

  it("the app has the commands the progress bar needs, and the window reports all three steps", () => {
    const app = readFileSync("src/App.tsx", "utf8");
    expect(rust).toMatch(/generate_handler!\[[^\]]*boot_step, splash_state/);
    for (const step of ["ui", "engine", "projects"]) expect(app).toContain(`booted("${step}"`);
  });
});

describe("the splash shows the current version", () => {
  const v = JSON.parse(readFileSync("public/version.json", "utf8"));
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const conf = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));

  it("version.json is in step with the app's version, so the splash never names an old release", () => {
    expect(v.version).toBe(pkg.version);
    expect(v.version).toBe(conf.version);
  });

  it("the splash reads the version and shows only that over the picture, so it is not crowded", () => {
    expect(html).toContain('fetch("version.json")');
    expect(html).not.toContain("New: ");
    expect(html).toContain('"Version " + v.version');
  });

  it("uses both opening pictures, and both are shipped", () => {
    for (const f of ["onboarding/splash_pulseframe.webp", "onboarding/splash_studio.webp"]) {
      expect(html).toContain(f);
      expect(readFileSync(`public/${f}`, "utf8").length).toBeGreaterThan(10000);
    }
  });
});
