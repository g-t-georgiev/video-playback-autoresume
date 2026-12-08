import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, test as base, type BrowserContext, type Page } from "@playwright/test";
import { mediaPlaybackShim, mediaSessionShim, serveYouTube, WATCH_URL } from "./youtube";

const dist = (path: string) => fileURLToPath(new URL(`../dist/${path}`, import.meta.url));
const EXTENSION_DIR = dist("extension/chromium");

/**
 * `extension` loads the unpacked Chromium extension (MAIN-world content
 * script); `userscript` and `userscript-webkit` inject the userscript build at
 * document start, like a userscript manager, in Chromium and in WebKit (Safari's
 * engine). All must record the same things.
 */
export const test = base.extend<{ context: BrowserContext; page: Page }>({
  context: async ({ browser }, use, testInfo) => {
    const context =
      testInfo.project.name === "extension"
        ? await chromium.launchPersistentContext("", {
            channel: "chromium",
            args: [
              `--disable-extensions-except=${EXTENSION_DIR}`,
              `--load-extension=${EXTENSION_DIR}`,
            ],
          })
        : await browser.newContext();

    // Before the probe (init scripts run before document-start content
    // scripts too), like the browser's own APIs would be.
    await context.addInitScript(mediaSessionShim);
    if (testInfo.project.name.startsWith("userscript")) {
      if (testInfo.project.use.browserName === "webkit") {
        await context.addInitScript(mediaPlaybackShim);
      }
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
