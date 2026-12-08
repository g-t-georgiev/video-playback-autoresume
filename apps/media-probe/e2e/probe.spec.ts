import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, expect, test as base, type BrowserContext, type Page } from "@playwright/test";
import { lastPause, playVideo, serveYouTube, WATCH_URL } from "./youtube";

const dist = (path: string) => fileURLToPath(new URL(`../dist/${path}`, import.meta.url));
const EXTENSION_DIR = dist("extension/chromium");

/**
 * `extension` loads the unpacked Chromium extension (MAIN-world content
 * script); `userscript` injects the userscript build at document start, like a
 * userscript manager. Both must record the same things.
 */
const test = base.extend<{ context: BrowserContext; page: Page }>({
  // Playwright requires an object pattern for the (unused) fixtures argument.
  // oxlint-disable-next-line no-empty-pattern
  context: async ({}, use, testInfo) => {
    const context =
      testInfo.project.name === "extension"
        ? await chromium.launchPersistentContext("", {
            channel: "chromium",
            args: [
              `--disable-extensions-except=${EXTENSION_DIR}`,
              `--load-extension=${EXTENSION_DIR}`,
            ],
          })
        : await (await chromium.launch()).newContext();

    if (testInfo.project.name === "userscript") {
      await context.addInitScript(readFileSync(dist("userscript/media-probe.user.js"), "utf8"));
    }
    await serveYouTube(context);
    await use(context);
    await context.close();
  },
  page: async ({ context }, use) => {
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(WATCH_URL);
    await page.waitForFunction(() => window.mediaProbe !== undefined);
    await use(page);
  },
});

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

test("the popup shows the recordings and sets the scenario", async ({ context, page }) => {
  test.skip(test.info().project.name !== "extension", "The popup is part of the extension.");

  await playVideo(page);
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
  await expect(popup.locator("#summary")).toContainText("(none)");

  await popup.locator("#scenario").fill("popup test");
  await popup.locator("#scenario-form button").click();

  await expect
    .poll(() => page.evaluate(() => window.mediaProbe!.snapshot().scenario))
    .toBe("popup test");
});
