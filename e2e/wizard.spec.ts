import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { showHomeWith } from "./helpers";

/** What the new-project wizard needs from the engine, answered in the page (the file picker, the audio probe, a new project, a lyrics file). */
async function stubWizardBackend(page: Page) {
  await page.evaluate(() => {
    const ti = (window as unknown as { __TAURI_INTERNALS__: { invoke: (...a: unknown[]) => Promise<unknown> } }).__TAURI_INTERNALS__;
    const orig = ti.invoke.bind(ti);
    const peaks = Array.from({ length: 200 }, (_, i) => Math.abs(Math.sin(i / 7)) * 0.8 + 0.1);
    ti.invoke = async (cmd: unknown, args: unknown, opts: unknown) => {
      const a = args as { action?: string } | undefined;
      if (cmd === "plugin:dialog|open") return "C:\\Music\\Exit Plan.mp3";
      if (cmd === "onboarding" && a?.action === "probe") return { kind: "audio", duration: 191.4, peaks, title: "Exit Plan" };
      if (cmd === "onboarding" && a?.action === "choreo_get") return { style: "", notes: "", intensity: 5 };
      if (cmd === "onboarding" && a?.action === "styles") return { styles: ["Hip-hop"] };
      if (cmd === "create_project") return "C:\\Users\\you\\Documents\\PULSEFRAME\\Exit Plan.pulseframe";
      if (cmd === "read_text") return "[Verse 1]\nMy mind is quiet\n\n[Chorus]\nI lock one eye on the door";
      if (cmd === "set_onboarding") return null;
      try { const r = await orig(cmd, args, opts); return r === undefined ? null : r; } catch { return null; }
    };
  });
}

test.describe("the new-project wizard", () => {
  test("walks the steps, and on the review the three ways to start are in view and the render modes show the choice", async ({ page }) => {
    await showHomeWith(page, []);
    await stubWizardBackend(page);
    await page.getByRole("button", { name: /New project/ }).click();
    await page.getByRole("button", { name: "Choose Music" }).click();
    await expect(page.getByText("Exit Plan.mp3")).toBeVisible();
    await expect(page.getByText("Step 1 of 6", { exact: false })).toHaveCount(0);            // step 1 has no "step of" line: the dots show it
    for (const title of ["Add Your Lyrics", "Add a Script", "Add Characters, Props & Environments", "Add Choreography"]) {
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await expect(page.getByText(title, { exact: false }).first()).toBeVisible();
    }
    await page.getByRole("button", { name: "Continue to review" }).click();
    await expect(page.locator(".wiz-review-eyebrow")).toHaveText("Production review");

    // the decision this whole wizard leads to is on screen, not under nine cards
    const paths = page.locator(".wiz-path");
    await expect(paths).toHaveCount(3);
    const vh = page.viewportSize()!.height;
    for (const p of await paths.all()) expect((await p.boundingBox())!.y + (await p.boundingBox())!.height).toBeLessThanOrEqual(vh);
    await expect(paths.first()).toContainText("Direct my video");

    // how it renders: nothing chosen yet, Balanced is the one marked, and choosing shows it
    const modes = page.getByRole("group", { name: "How it renders" }).getByRole("button");
    await expect(modes).toHaveCount(4);
    await expect(modes.nth(2)).toContainText("Recommended");
    for (const m of await modes.all()) await expect(m).toHaveAttribute("aria-pressed", "false");
    await modes.nth(2).click();
    await expect(modes.nth(2)).toHaveAttribute("aria-pressed", "true");
    await expect(modes.nth(2)).toContainText("Chosen");
    await expect(modes.nth(0)).toHaveAttribute("aria-pressed", "false");
  });

  test("the review step has no serious accessibility problems", async ({ page }) => {
    await showHomeWith(page, []);
    await stubWizardBackend(page);
    await page.getByRole("button", { name: /New project/ }).click();
    await page.getByRole("button", { name: "Choose Music" }).click();
    await expect(page.getByText("Exit Plan.mp3")).toBeVisible();            // the song has to be in before Next works
    for (const title of ["Add Your Lyrics", "Add a Script", "Add Characters, Props & Environments", "Add Choreography"]) {       // one step at a time: a click is lost if it lands mid-change
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await expect(page.getByText(title, { exact: false }).first()).toBeVisible();
    }
    await page.getByRole("button", { name: "Continue to review" }).click();
    await expect(page.locator(".wiz-review-eyebrow")).toHaveText("Production review");
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });

  test("the lyrics step shows every section tag, not only the first eight", async ({ page }) => {
    await showHomeWith(page, []);
    await stubWizardBackend(page);
    await page.getByRole("button", { name: /New project/ }).click();
    await page.getByRole("button", { name: "Choose Music" }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    const names = ["Intro", "Verse 1", "Pre-Chorus", "Chorus", "Verse 2", "Pre-Chorus", "Chorus", "Bridge", "Final Chorus", "Outro"];
    await page.getByRole("textbox", { name: "Lyrics" }).fill(names.map((n) => `[${n}]\nA line`).join("\n"));
    await expect(page.locator(".wiz-tag")).toHaveText(names);
  });
});
