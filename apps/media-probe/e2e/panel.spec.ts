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

  test("starts a recording with the selected tags, locks them, and stops", async ({ page }) => {
    await page.evaluate(() => window.mediaProbe!.stop());
    const panel = page.locator("#media-probe-panel");
    await panel.getByRole("button", { name: /Media probe/ }).click();
    const start = panel.getByRole("button", { name: "Start", exact: true });
    await page.evaluate(() => window.mediaProbe!.setTags([]));
    await expect(start).toBeDisabled();

    const mediaKey = panel.getByRole("button", { name: "media key", exact: true });
    await mediaKey.click();
    await expect(mediaKey).toHaveAttribute("aria-pressed", "true");
    await start.click();
    await expect(panel.locator(".recording-state")).toHaveText(/^Recording #/);

    // The starting tag is locked; others can be added.
    await expect(mediaKey).toHaveAttribute("aria-disabled", "true");
    // Playwright won't click an `aria-disabled` element: dispatch it, as a user's click would.
    await mediaKey.dispatchEvent("click");
    await panel.getByRole("textbox").fill("my own test");
    await panel.getByRole("button", { name: "Add", exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => window.mediaProbe!.snapshot().tags))
      .toEqual(["media key", "my own test"]);

    // Pauses are labeled with them.
    await page.locator("#pause").click();
    await expect.poll(() => lastPause(page)).toMatchObject({ tags: ["media key", "my own test"] });

    await panel.getByRole("button", { name: "Stop", exact: true }).click();
    await expect(panel.locator(".recording-state")).toHaveText("Not recording");
    await expect(mediaKey).toHaveAttribute("aria-disabled", "false");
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
