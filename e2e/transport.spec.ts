import { expect, test, type Page } from "@playwright/test";
import { openStudio } from "./helpers";

/** The transport under the viewer: play, pause, back to start, to end, the scrub slider and the keys. The song is the clock, so these read the clock label. */
const clock = (page: Page) => page.locator(".transport .time");
const seconds = async (page: Page) => {
  const t = (await clock(page).textContent()) ?? "0:00";
  const [m, s] = t.split("/")[0].trim().split(":").map(Number);
  return m * 60 + s;
};
const slider = (page: Page) => page.getByRole("slider", { name: "Scrub through the video" });

test.describe("play, rewind and the scrub slider", () => {
  test("the scrub slider moves the clock, both ways, and stays inside the song", async ({ page }) => {
    await openStudio(page);
    const max = Number(await slider(page).getAttribute("max"));
    expect(max).toBeGreaterThan(5);
    await slider(page).fill(String(max / 2));
    expect(Math.abs((await seconds(page)) - max / 2)).toBeLessThan(1.1);
    await slider(page).fill("3");
    expect(Math.abs((await seconds(page)) - 3)).toBeLessThan(1.1);
    await slider(page).fill(String(max));
    expect(Math.abs((await seconds(page)) - max)).toBeLessThan(1.1);
    await slider(page).fill("0");
    expect(await seconds(page)).toBe(0);
  });

  test("back to start and to end jump the clock and the slider together", async ({ page }) => {
    await openStudio(page);
    const max = Number(await slider(page).getAttribute("max"));
    await page.getByRole("button", { name: "To end" }).click();
    expect(Math.abs((await seconds(page)) - max)).toBeLessThan(1.1);
    expect(Number(await slider(page).inputValue())).toBeCloseTo(max, 0);
    await page.getByRole("button", { name: "Back to start" }).click();
    expect(await seconds(page)).toBe(0);
    expect(Number(await slider(page).inputValue())).toBe(0);
  });

  test("play runs the clock forward, pause holds it, and a scrub while playing carries on from there", async ({ page }) => {
    await openStudio(page);
    await page.getByRole("button", { name: "Play" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect.poll(() => seconds(page), { timeout: 8000 }).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
    const held = await seconds(page);
    await page.waitForTimeout(1500);
    expect(await seconds(page)).toBe(held);
    await slider(page).fill("4");
    expect(Math.abs((await seconds(page)) - 4)).toBeLessThan(1.1);
    await page.getByRole("button", { name: "Play" }).click();
    await expect.poll(() => seconds(page), { timeout: 8000 }).toBeGreaterThanOrEqual(4);
    await page.getByRole("button", { name: "Pause" }).click();
  });

  test("the keys still work right after dragging the slider: J steps back five seconds, Home goes to the start, Space plays and pauses", async ({ page }) => {
    await openStudio(page);
    await slider(page).fill("12");            // the slider keeps focus, as it does after a drag
    await page.keyboard.press("j");
    const back = await seconds(page);
    expect(back).toBeLessThan(12);
    expect(back).toBeGreaterThanOrEqual(6);
    await page.keyboard.press("Home");
    expect(await seconds(page)).toBe(0);
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  });

  test("dragging on the timeline scrubs, and clicking before the start stays at zero", async ({ page }) => {
    await openStudio(page);
    const wave = page.locator(".tl-wave");
    await wave.scrollIntoViewIfNeeded();
    const box = (await wave.boundingBox())!;
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.4, box.y + 10, { steps: 6 });
    await page.mouse.up();
    expect(await seconds(page)).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Back to start" }).click();
    await page.mouse.click(box.x + 1, box.y + 10);
    expect(await seconds(page)).toBeLessThan(1);
  });
});
