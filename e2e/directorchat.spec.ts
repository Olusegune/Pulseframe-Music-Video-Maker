import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { openStudio, showTools } from "./helpers";

test.describe("Ask the director, docked", () => {
  async function open(page: import("@playwright/test").Page) {
    await openStudio(page);
    const panel = page.getByRole("complementary", { name: "Assistant" });
    await panel.getByRole("button", { name: /Ask the director/ }).click();            // folded on a narrow window until asked for
    await expect(panel.getByRole("textbox", { name: "Your message" })).toBeVisible();
    return panel;
  }

  test("a starter question gets an answer and a change is only a suggestion", async ({ page }) => {
    const panel = await open(page);
    await expect(panel).toContainText("Goes to OpenAI");
    await panel.getByRole("button", { name: "Direct it like Ryan Coogler" }).click();
    const log = panel.getByRole("log", { name: "Conversation" });
    await expect(log).toContainText("I've proposed directing it in Ryan Coogler's manner");
    await expect(log).toContainText("Proposed: set director style. Waiting for you");
    await expect(panel.getByRole("checkbox")).not.toBeChecked();                     // asking first is the default
  });

  test("Enter sends, an empty message cannot be sent, and folding keeps the conversation", async ({ page }) => {
    const panel = await open(page);
    await expect(panel.getByRole("button", { name: "Send", exact: true })).toBeDisabled();
    const box = panel.getByRole("textbox", { name: "Your message" });
    await box.fill("how is my project?");
    await box.press("Enter");
    await expect(panel.getByRole("log", { name: "Conversation" })).toContainText("Every shot has a keyframe");
    await panel.getByRole("button", { name: "Fold the assistant away" }).click();
    await expect(box).toHaveCount(0);
    await panel.getByRole("button", { name: /Ask the director/ }).click();
    await expect(panel.getByRole("log", { name: "Conversation" })).toContainText("Every shot has a keyframe");
  });

  test("on a wide window it starts folded, opens beside the studio, and the tool list still reaches it", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 950 });
    await openStudio(page); await showTools(page);
    const panel = page.getByRole("complementary", { name: "Assistant" });
    const box = panel.getByRole("textbox", { name: "Your message" });
    await expect(box).toHaveCount(0);
    await panel.getByRole("button", { name: /Ask the director/ }).click();
    await expect(box).toBeVisible();
    expect(await page.locator(".topbar").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);      // the top bar still fits beside it
    await page.getByRole("button", { name: "Fold the assistant away" }).click();
    const rail = page.locator(".rail");
    await rail.locator('.rail-fold:has-text("Plan")').click();
    await rail.locator("#rail-group-plan").getByRole("button", { name: "Ask the director" }).click();
    await expect(box).toBeFocused();
  });

  test("what's next is in one place: above the player, or at the top of the panel when it is open", async ({ page }) => {
    await openStudio(page);
    const next = page.getByRole("region", { name: "What's next" });
    await expect(next).toHaveCount(1);
    await expect(page.locator("main .whats-next")).toHaveCount(1);
    await page.getByRole("complementary", { name: "Assistant" }).getByRole("button", { name: /Ask the director/ }).click();
    await expect(page.locator(".assist .whats-next")).toHaveCount(1);
    await expect(next).toHaveCount(1);
  });

  test("it has no serious accessibility problems", async ({ page }) => {
    const panel = await open(page);
    await panel.getByRole("button", { name: "Direct it like Ryan Coogler" }).click();
    await expect(panel.getByRole("log", { name: "Conversation" })).toContainText("proposed");
    const { violations } = await new AxeBuilder({ page }).include(".assist").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
});
