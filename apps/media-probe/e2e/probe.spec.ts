import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { lastPause, playVideo, startRecording } from "./youtube";

test("keeps nothing until a recording starts", async ({ page }) => {
  await playVideo(page);
  await page.locator("#pause").click();

  expect(await page.evaluate(() => window.mediaProbe!.events())).toEqual([]);
});

test("keeps nothing after a recording stops", async ({ page }) => {
  await playVideo(page);
  await startRecording(page);
  await page.locator("#pause").click();
  await expect.poll(() => lastPause(page)).toBeDefined();

  await page.evaluate(() => window.mediaProbe!.stop());
  const total = await page.evaluate(() => window.mediaProbe!.total());
  await playVideo(page);
  await page.locator("#pause").click();
  await page.waitForFunction(() => (document.getElementById("video") as HTMLVideoElement).paused);

  expect(await page.evaluate(() => window.mediaProbe!.total())).toBe(total);
  expect(await page.evaluate(() => window.mediaProbe!.events().at(-1))).toMatchObject({
    kind: "recording",
    state: "stop",
  });
});

test("goes on with a recording after a reload", async ({ page }) => {
  await startRecording(page, ["reload"]);
  await page.evaluate(() => window.mediaProbe!.exportJson());

  await page.reload();
  await page.waitForFunction(() => window.mediaProbe !== undefined);

  expect(await page.evaluate(() => window.mediaProbe!.snapshot())).toMatchObject({
    recording: true,
    tags: ["reload"],
  });
  const resume = await page.evaluate(() =>
    window.mediaProbe!.events().find((e) => e.kind === "recording" && e.state === "resume"),
  );
  expect(resume).toMatchObject({
    kind: "recording",
    state: "resume",
    tags: ["reload"],
    lateInstall: false,
  });

  // And keeps recording on the new page.
  await playVideo(page);
  await page.locator("#pause").click();
  await expect
    .poll(() => lastPause(page))
    .toMatchObject({ tags: ["reload"], verdict: "user-input" });
});

test("starts before the page's scripts and sees their Media Session handlers", async ({ page }) => {
  // The page registered its handlers while loading, long before this start.
  await startRecording(page);
  const [start] = await page.evaluate(() => window.mediaProbe!.events());

  expect(start).toMatchObject({
    kind: "recording",
    state: "start",
    lateInstall: false,
    handlers: expect.arrayContaining([
      {
        action: "pause",
        origin: "page-script",
        scripts: ["www.youtube.com/s/player/base.js"],
      },
    ]),
  });
});

test("attributes a click on the player to the user", async ({ page }) => {
  await playVideo(page);
  await startRecording(page);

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
  await startRecording(page);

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
  await startRecording(page);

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
  await startRecording(page);

  await page.evaluate(() => window.postMessage("pause-later", "*"));

  await expect
    .poll(() => lastPause(page), { timeout: 5_000 })
    .toMatchObject({
      verdict: "page-script",
      userIntent: false,
      evidence: { callOrigin: "page-script", inputAgoMs: null },
    });
});
