import { expect, test } from "@playwright/test";
import { openApp, sampleProjects, showHomeWith } from "./helpers";

test.describe("Home", () => {
  test("with projects, it leads with the latest one and a click carries on into the Studio", async ({ page }) => {
    await openApp(page);
    const cont = page.getByRole("region", { name: "Continue where you left off" });
    await expect(cont).toBeVisible();
    await expect(cont.getByRole("heading")).toHaveText("Exit Plan");
    await expect(page.getByText("Start something new")).toBeVisible();
    await cont.getByRole("button", { name: "Continue" }).click();
    await expect(page.locator(".topbar")).toBeVisible();
    await expect(page.locator(".rail")).toBeVisible();
  });

  test("on a first visit, it offers two clear ways in and the free sample", async ({ page }) => {
    await showHomeWith(page, []);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("DIRECT MUSIC");
    await expect(page.getByRole("button", { name: /Create from song/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /New project/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Try the free sample project/ })).toBeVisible();
    await expect(page.getByRole("region", { name: "Continue where you left off" })).toHaveCount(0);
  });

  test("earlier projects are uniform cards with a plain status, and a stale listen is not called 'Listening'", async ({ page }) => {
    await showHomeWith(page, sampleProjects());
    await expect(page.getByRole("region", { name: "Continue where you left off" }).getByRole("heading")).toHaveText("Midnight Drive");
    await expect(page.getByText("Earlier projects")).toBeVisible();
    await expect(page.getByText("Song not mapped yet")).toBeVisible();
    await expect(page.getByText("Listening…")).toHaveCount(0);
    const heights = await page.locator(".project-card").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(new Set(heights).size).toBe(1);                                    // the long title wraps inside its card, it does not make it taller
  });

  test("the new project wizard opens, with the first of its six steps", async ({ page }) => {
    await showHomeWith(page, []);
    await page.getByRole("button", { name: /New project/ }).click();
    await expect(page.getByText("Upload Your Music")).toBeVisible();
    await expect(page.getByRole("button", { name: "Choose Music" })).toBeVisible();
  });
});
