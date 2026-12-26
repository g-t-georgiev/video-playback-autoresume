import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, expect, test as base, type BrowserContext } from "@playwright/test";
import { BASE_URL } from "../playwright.config";
import { DemoPage } from "./demo-page";
import { runMediaSessionAction, shimMediaSession } from "./media-session";

const EXTENSION_DIR = fileURLToPath(new URL("../dist/extension/chromium", import.meta.url));
const YOUTUBE = "https://www.youtube.com";

/**
 * Loads the unpacked Chromium extension and serves the demo page under a
 * youtube.com URL, so the manifest's content-script match pattern applies.
 */
const test = base.extend<{ context: BrowserContext }>({
  // Playwright requires an object pattern for the (unused) fixtures argument.
  // oxlint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      args: [`--disable-extensions-except=${EXTENSION_DIR}`, `--load-extension=${EXTENSION_DIR}`],
    });

    await context.route(`${YOUTUBE}/**`, async (route) => {
      const url = new URL(route.request().url());

      // The extension provides the widget, so drop the demo's scriptlet copy.
      if (url.pathname === "/user-video-autoresume.js") {
        return route.fulfill({ contentType: "text/javascript", body: "" });
      }

      const response = await route.fetch({ url: `${BASE_URL}${url.pathname}${url.search}` });
      return route.fulfill({ response });
    });

    await use(context);
    await context.close();
  },
  page: async ({ context }, use) => {
    await use(context.pages()[0] ?? (await context.newPage()));
  },
});

test.skip(!existsSync(EXTENSION_DIR), "Run `bun run build:extension` first.");

/** The parts of the extension API the tests call in the service worker. */
declare const chrome: {
  tabs: { query(query: object): Promise<{ id?: number }[]> };
  action: { getBadgeText(details: { tabId?: number }): Promise<string> };
  storage: { local: { set(items: object): Promise<void> } };
};

test("the content script mounts the widget on youtube.com", async ({ page }) => {
  const demo = new DemoPage(page);
  await demo.goto(`${YOUTUBE}/demo/`);

  await expect(demo.widget.pane).toHaveCount(1);
  await expect(demo.widget.checkbox).toBeChecked();
});

test("the content script resumes and confirms the prompt", async ({ page }) => {
  const demo = new DemoPage(page);
  await demo.goto(`${YOUTUBE}/demo/`);

  await demo.force("prompt");

  await demo.expectPlaying();
  await expect(demo.prompt).toHaveCount(0);
  await expect(demo.stat("widget-confirms")).toHaveText("1");
});

test("a headset button pause is left alone, via the page-world relay", async ({ page }) => {
  await shimMediaSession(page);
  const demo = new DemoPage(page);
  await demo.goto(`${YOUTUBE}/demo/`);

  await runMediaSessionAction(page, "pause");

  await demo.expectStaysPaused();
});

test("the content script saves the toggle in extension storage", async ({ page }) => {
  const demo = new DemoPage(page);
  await demo.goto(`${YOUTUBE}/demo/`);

  await demo.widget.toggle.click();
  await page.reload();
  await expect(demo.widget.text).toBeVisible();

  await expect(demo.widget.checkbox).not.toBeChecked();
  // Saved by the extension, not in the page's own storage.
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("the toolbar badge counts the tab's resumes and shows when it's off", async ({
  context,
  page,
}) => {
  const demo = new DemoPage(page);
  await demo.goto(`${YOUTUBE}/demo/`);
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  /** The active tab's badge, as the background script set it. */
  const badge = () =>
    worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      return chrome.action.getBadgeText({ tabId: tab!.id });
    });

  await expect.poll(badge).toBe("");

  await demo.force("prompt");
  await demo.expectPlaying();
  await expect.poll(badge).toBe("1");

  await demo.widget.toggle.click();
  await expect.poll(badge).toBe("off");

  // What clicking the toolbar button does: auto-resume comes back on in the tab.
  await worker.evaluate(() => chrome.storage.local.set({ enabled: true }));
  await expect(demo.widget.checkbox).toBeChecked();
  await expect.poll(badge).toBe("");
});

test("the content script is not injected on other sites", async ({ page }) => {
  await page.goto(`${BASE_URL}/demo/`);
  await page.route("**/user-video-autoresume.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: "" }),
  );
  await page.reload();
  await page.waitForTimeout(1_000);

  await expect(page.locator(".status-switch")).toHaveCount(0);
});
