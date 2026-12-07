import { expect, type Page } from "@playwright/test";

/** Open the app's preview with its sample data. Animations are switched off: a fade-in that has not finished is not a state anyone needs to test, and it makes colours and focus flaky. */
export async function openApp(page: Page) {
  await page.goto("/?mock");
  await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; }" });
  await expect(page.locator(".home")).toBeVisible();
}

/** Home -> the sample project's Studio (the welcome tour is skipped). */
export async function openStudio(page: Page) {
  await openApp(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator(".topbar")).toBeVisible();
  await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; }" });
  const skip = page.getByRole("button", { name: "Skip", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
}

/** Put a project list in front of the engine's answer, then go Home (the page asks for the list once, when Home opens). */
export async function showHomeWith(page: Page, list: unknown[]) {
  await openStudio(page);
  await page.evaluate((l) => {
    const ti = (window as unknown as { __TAURI_INTERNALS__: { invoke: (...a: unknown[]) => Promise<unknown> } }).__TAURI_INTERNALS__;
    const orig = ti.invoke.bind(ti);
    ti.invoke = async (c: unknown, a: unknown, o: unknown) => (c === "list_projects" ? l : orig(c, a, o));
  }, list);
  await page.locator(".rail").getByRole("button", { name: "Home" }).click();
  await expect(page.locator(".home")).toBeVisible();
}

const DAY = 86400;
export const sampleProjects = () => {
  const n = Math.floor(Date.now() / 1000);
  return [
    { title: "Midnight Drive", dir: "C:\\p\\1", modified: n - 3600, state: "directed", song: "a.wav" },
    { title: "Neon Rain: the lyric video", dir: "C:\\p\\2", modified: n - DAY, state: "analyzed", song: "b.wav" },
    { title: "Summer Anthem (first draft, with a long title that wraps over two lines)", dir: "C:\\p\\3", modified: n - 3 * DAY, state: "analyzing", song: "c.wav" },
  ];
};

/** Select a shot on the timeline by its number. */
export async function selectShot(page: Page, id = "01-04") {
  await page.locator(".shot-card", { hasText: id }).first().click();
  await expect(page.locator(".insp-tabs")).toBeVisible();
}

/** Simple mode keeps the rail's four groups behind "More tools": bring them out. */
export async function showTools(page: Page) {
  const more = page.locator(".rail").getByRole("button", { name: "More tools" });
  if (await more.isVisible().catch(() => false)) await more.click();
}
