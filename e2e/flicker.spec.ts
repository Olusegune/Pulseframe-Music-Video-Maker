import { expect, test } from "@playwright/test";
import { openStudio, showTools } from "./helpers";

test("the layout settles at every window width instead of flickering", async ({ page }) => {
  await page.setViewportSize({ width: 1700, height: 900 });
  await page.addInitScript(() => localStorage.setItem("pf-insp-w", "520"));      // the panel was dragged wider than usual
  await openStudio(page); await showTools(page);
  await page.getByRole("button", { name: "Director Mode" }).click();
  const unsettled: string[] = [];
  for (const width of [1100, 1280, 1320, 1335, 1365, 1385, 1400, 1415, 1450, 1490, 1600, 1850, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(250);
      const seen = await page.evaluate(() => new Promise<string[]>((done) => {
        const got = new Set<string>(); let n = 0, last = "", changes = 0;
        const step = () => {
          const now = `${Math.round(document.querySelector(".inspector")!.getBoundingClientRect().width)}`;
          if (last && now !== last) changes++;
          last = now; got.add(now);
          if (++n < 20) requestAnimationFrame(step); else done(changes > 1 ? [...got] : []);
        };
        requestAnimationFrame(step);
      }));
      if (seen.length) unsettled.push(`${width}: ${seen.join("/")}`);
  }
  expect(unsettled).toEqual([]);
});

test("the player bar stays inside its column on a small window", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  await openStudio(page); await showTools(page);
  await page.getByRole("button", { name: "Director Mode" }).click();
  const over = await page.evaluate(() => {
    const column = document.querySelector("main.center")!.getBoundingClientRect();
    return [...document.querySelectorAll(".transport, .transport > *")].map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 0 && (r.left < column.left - 1 || r.right > column.right + 1)).length;
  });
  expect(over).toBe(0);
});
