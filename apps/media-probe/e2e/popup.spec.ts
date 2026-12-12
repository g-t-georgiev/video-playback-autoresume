import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { lastPause, playVideo, startRecording } from "./youtube";

// The popup is part of the extension: only the `extension` project runs this file.
test("the popup shows the recordings, adds tags and stops the recording", async ({
  context,
  page,
}) => {
  await playVideo(page);
  await startRecording(page);
  await page.locator("#pause").click();
  await expect.poll(() => lastPause(page)).toBeDefined();

  // The extension has no background worker to read its ID from: ask the extensions page.
  const extensionsPage = await context.newPage();
  await extensionsPage.goto("chrome://extensions/");
  const extensionId = await extensionsPage.evaluate(async () => {
    const api = (
      globalThis as {
        chrome?: { developerPrivate?: { getExtensionsInfo(): Promise<{ id: string }[]> } };
      }
    ).chrome;
    return (await api?.developerPrivate?.getExtensionsInfo())?.[0]?.id;
  });
  await extensionsPage.close();
  expect(extensionId).toBeTruthy();

  const popup = await context.newPage();
  // In a tab, the popup itself is the active tab: point its lookup at the YouTube tab.
  await popup.addInitScript(() => {
    const tabs = (
      globalThis as unknown as { chrome: { tabs: { query: (q: object) => Promise<unknown> } } }
    ).chrome.tabs;
    const query = tabs.query.bind(tabs);
    tabs.query = (q: object) =>
      "active" in q ? query({ url: "*://www.youtube.com/*" }) : query(q);
  });
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);

  await expect(popup.locator("#recent")).toContainText("user-input");
  await expect(popup.locator("#summary")).toContainText("e2e");

  await expect(popup.locator("#recording-state")).toHaveText(/^Recording #/);
  await expect(popup.locator('.chips [data-tag="e2e"]')).toHaveAttribute("aria-disabled", "true");

  await popup.locator("#new-tag").fill("popup test");
  await popup.locator("#tag-form button").click();
  await expect
    .poll(() => page.evaluate(() => window.mediaProbe!.snapshot().tags))
    .toEqual(["e2e", "popup test"]);
  await expect(popup.locator('.chips [data-tag="popup test"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await popup.locator("#record").click();
  await expect.poll(() => page.evaluate(() => window.mediaProbe!.isRecording())).toBe(false);
  await expect(popup.locator("#recording-state")).toHaveText("Not recording");

  // The tags stay selected: Start records them again.
  await popup.locator("#record").click();
  await expect
    .poll(() => page.evaluate(() => window.mediaProbe!.snapshot()))
    .toMatchObject({ recording: true, lockedTags: ["e2e", "popup test"] });
  await expect(popup.locator("#recording-state")).toHaveText(/^Recording #/);
});
