import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { lastPause, playVideo, startRecording } from "./youtube";

/** The in-page panel: every build has it (extension, userscript, Brave scriptlet). */
test.describe("the in-page panel", () => {
  test.beforeEach(async ({ page }) => {
    await playVideo(page);
    await startRecording(page);
  });

  test("opens from its launcher and shows the recordings live", async ({ page }) => {
    const panelHost = page.locator("#media-probe-panel");
    await panelHost.getByRole("button", { name: /Media probe/ }).click();
    const panel = panelHost.getByRole("region", { name: "Media probe" });
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-now="video"]')).toHaveText("playing");
    await expect(panel.locator('[data-now="media-keys"]')).toContainText("pause");

    await page.locator("#pause").click();

    await expect(panel.locator('[data-now="video"]')).toHaveText("paused");
    await expect(panel.getByRole("tabpanel")).toContainText("user-input");
  });

  test("sets the scenario, by preset or typed", async ({ page }) => {
    const panel = page.locator("#media-probe-panel");
    await panel.getByRole("button", { name: /Media probe/ }).click();

    await panel.getByRole("button", { name: "media key", exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => window.mediaProbe!.snapshot().tags))
      .toEqual(["media key"]);

    await panel.getByRole("textbox").fill("my own test");
    await panel.getByRole("button", { name: "Set", exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => window.mediaProbe!.snapshot().tags))
      .toEqual(["my own test"]);

    // Pauses are labeled with it.
    await page.locator("#pause").click();
    await expect.poll(() => lastPause(page)).toMatchObject({ tags: ["my own test"] });
  });

  test("using it isn't taken for the user's input, nor for YouTube's shortcuts", async ({
    page,
  }) => {
    await page.evaluate(() => {
      (window as unknown as { pageKeys: string[] }).pageKeys = [];
      document.addEventListener("keydown", (event) =>
        (window as unknown as { pageKeys: string[] }).pageKeys.push(event.key),
      );
    });
    const panel = page.locator("#media-probe-panel");
    await panel.getByRole("button", { name: /Media probe/ }).click();

    // "k" is YouTube's play/pause shortcut.
    await panel.getByRole("textbox").pressSequentially("k test");

    expect(
      await page.evaluate(() => (window as unknown as { pageKeys: string[] }).pageKeys),
    ).toEqual([]);
    const inputs = await page.evaluate(
      () => window.mediaProbe!.events().filter((event) => event.kind === "input").length,
    );
    expect(inputs).toBe(0);
  });

  test("exports the recordings as JSON", async ({ page }) => {
    const panel = page.locator("#media-probe-panel");
    await panel.getByRole("button", { name: /Media probe/ }).click();

    const download = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Export JSON" }).click();

    expect((await download).suggestedFilename()).toMatch(/^media-probe-.*\.json$/);
  });
});
