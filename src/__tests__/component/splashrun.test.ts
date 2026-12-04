// @vitest-environment jsdom
// Runs the splash page's own script against a stand-in app.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const html = readFileSync("public/splash.html", "utf8");
const body = html.slice(html.indexOf("<body>") + 6, html.indexOf("<script>"));
const script = html.slice(html.indexOf("<script>") + 8, html.indexOf("</script>"));

let state: Record<string, string> = {};
const invoke = vi.fn((cmd: string) => Promise.resolve(cmd === "splash_state" ? { ...state } : null));

function open() {
  document.body.className = "";
  document.body.innerHTML = body;
  new Function(script)();
}
const tick = () => vi.advanceTimersByTimeAsync(130);
const text = () => document.getElementById("status")!.textContent;
const width = () => document.getElementById("fill")!.style.width;
const art = () => /art-(\w+)/.exec(document.body.className)![1];

beforeEach(() => {
  vi.useFakeTimers();
  state = {};
  invoke.mockClear();
  localStorage.clear();
  vi.stubGlobal("fetch", () => Promise.reject(new Error("no version file here")));
  (window as unknown as { __TAURI_INTERNALS__: unknown }).__TAURI_INTERNALS__ = { invoke };
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("the splash progress", () => {
  it("does not move until the app reports a step, however long that takes", async () => {
    open();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(width()).toBe("0%");
    expect(text()).toBe("Preparing your studio");
  });

  it("follows the steps and then offers to open on a click", async () => {
    open();
    document.getElementById("art")!.click();
    expect(invoke).not.toHaveBeenCalledWith("splash_close", expect.anything());
    state = { ui: "ok" };
    await tick();
    expect(width()).toBe("33%");
    expect(text()).toBe("Checking the engine");
    state = { ui: "ok", engine: "ok", projects: "ok" };
    await tick();
    expect(width()).toBe("100%");
    expect(text()).toBe("Studio ready. Click to open.");
    document.getElementById("art")!.click();
    expect(invoke).toHaveBeenCalledWith("splash_close", { guide: false });
  });

  it("says when something is wrong instead of claiming the studio is ready", async () => {
    state = { ui: "ok", engine: "setup", projects: "failed" };
    open();
    await tick();
    expect(text()).toBe("The engine needs setting up. Your projects could not be read");
  });
});

describe("the opening picture", () => {
  it("never repeats the one shown last time", () => {
    open();
    let last = art();
    for (let i = 0; i < 6; i++) {
      open();
      expect(art()).not.toBe(last);
      last = art();
    }
  });

  it("stays on the one chosen in Settings, and ignores a value it does not know", () => {
    localStorage.setItem("pf-splash-pin", "studio");
    for (let i = 0; i < 4; i++) { open(); expect(art()).toBe("studio"); }
    localStorage.setItem("pf-splash-pin", "nonsense");
    open();
    expect(["classic", "studio"]).toContain(art());
  });
});
