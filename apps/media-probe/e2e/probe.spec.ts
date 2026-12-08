import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { lastPause, playVideo } from "./youtube";

test("starts before the page's scripts and sees their Media Session handlers", async ({ page }) => {
  const events = await page.evaluate(() => window.mediaProbe!.events());

  expect(events).toContainEqual(expect.objectContaining({ kind: "install", lateInstall: false }));
  expect(events).toContainEqual(
    expect.objectContaining({
      kind: "handler",
      action: "pause",
      registered: true,
      origin: "page-script",
      scripts: ["www.youtube.com/s/player/base.js"],
    }),
  );
});

test("attributes a click on the player to the user", async ({ page }) => {
  await playVideo(page);

  await page.locator("#pause").click();

  await expect
    .poll(() => lastPause(page))
    .toMatchObject({
      verdict: "user-input",
      userIntent: true,
      player: true,
      evidence: { callOrigin: "page-script" },
    });
});

test("attributes a Media Session action (media key, OS panel) to the user", async ({ page }) => {
  await playVideo(page);

  // What the browser does on a media key: call the page's handler. Automation
  // can't press a real one (Playwright's key events reach only the DOM).
  await page.evaluate(() =>
    (window as unknown as { __mediaSessionAction(action: string): void }).__mediaSessionAction(
      "pause",
    ),
  );

  await expect
    .poll(() => lastPause(page))
    .toMatchObject({ verdict: "media-session", userIntent: true });
});

test("attributes a pause from the console", async ({ page }) => {
  await playVideo(page);

  await page.evaluate(() => (document.getElementById("video") as HTMLVideoElement).pause());

  await expect
    .poll(() => lastPause(page))
    .toMatchObject({
      verdict: "console",
      evidence: { callOrigin: "console" },
    });
});

test("attributes the page pausing on its own to page script", async ({ page }) => {
  await playVideo(page);

  await page.evaluate(() => window.postMessage("pause-later", "*"));

  await expect
    .poll(() => lastPause(page), { timeout: 5_000 })
    .toMatchObject({
      verdict: "page-script",
      userIntent: false,
      evidence: { callOrigin: "page-script", inputAgoMs: null },
    });
});
