import { expect, test, type Page } from "@playwright/test";
import { openStudio, selectShot } from "./helpers";

/** In the inspector: pill labels squeezed onto two lines, and anything pushed out of the side of the panel. */
const squeezed = (page: Page) => page.evaluate(() => {
  const panel = document.querySelector(".inspector") as HTMLElement;
  const edge = panel.getBoundingClientRect();
  const bad: string[] = [];
  for (const el of Array.from(panel.querySelectorAll<HTMLElement>("*"))) {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (!r.width || !r.height || s.visibility === "hidden") continue;
    const text = (el.textContent || "").trim();
    const pill = parseFloat(s.borderTopLeftRadius) >= 20 && el.children.length === 0 && text.length > 0 && text.length <= 24;
    if (pill && r.height > parseFloat(s.fontSize) * 2.4 + parseFloat(s.paddingTop) + parseFloat(s.paddingBottom)) bad.push(`two lines: .${el.className} "${text}"`);
    let scrolls = false;
    for (let p = el.parentElement; p && p !== panel; p = p.parentElement) if (["auto", "scroll", "hidden"].includes(getComputedStyle(p).overflowX)) scrolls = true;
    if (!scrolls && r.right > edge.right + 1) bad.push(`outside the panel: ${el.tagName}.${el.className} "${text.slice(0, 30)}"`);
  }
  return [...new Set(bad)];
});

test("the narrowest inspector squeezes no label and loses nothing off its side", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  await page.addInitScript(() => localStorage.setItem("pf-insp-w", "320"));
  await openStudio(page);
  const found: string[] = [];
  const look = async (where: string) => found.push(...(await squeezed(page)).map((x) => `${where}: ${x}`));
  await look("project");
  await page.getByRole("button", { name: "Director Mode", exact: true }).click();
  await selectShot(page);
  const tabs = page.locator(".insp-tabs [role=tab]");
  expect(await tabs.count()).toBeGreaterThan(1);
  for (const tab of await tabs.all()) await expect(tab).toBeInViewport({ ratio: 1 });          // no tab hidden off the side
  let pickers = 0;
  for (let i = 0; i < (await tabs.count()); i++) {
    await tabs.nth(i).click();
    const name = (await tabs.nth(i).textContent()) ?? String(i);
    for (const more of await page.locator(".inspector details:not([open]) > summary").all()) if (await more.isVisible()) await more.click({ timeout: 1000 }).catch(() => {});
    for (const picker of await page.locator(".inspector .mp-current[aria-expanded=false]").all()) {
      if (await picker.isVisible()) { await picker.click(); pickers++; }
    }
    await look(name);
  }
  expect(pickers).toBeGreaterThan(0);          // the check means nothing if no model list was ever open
  expect(found).toEqual([]);
});
