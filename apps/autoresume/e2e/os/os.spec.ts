import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { BASE_URL } from "../../playwright.config";
import {
  RealBrowser,
  sleep,
  type RealPage,
  type RoutedRequest,
  type RoutedResponse,
} from "./real-browser";
import { windowsMediaControls as os } from "./windows-media";

/**
 * The real thing, end to end, on Windows: a plain Chromium (see `RealBrowser`)
 * with the page really hidden, minimized or behind another window, and the
 * OS media controls (the media flyout, the keyboard Play/Pause key; headset
 * buttons go the same way) going through Windows to the browser and the
 * demo's Media Session handlers, as on YouTube.
 *
 * It takes over the screen's focus and presses a system-wide media key, so it
 * only runs when asked: `bun run test:e2e:os`.
 */

const EXTENSION_DIR = fileURLToPath(new URL("../../dist/extension/chromium", import.meta.url));
const YOUTUBE = "https://www.youtube.com";

type Variant = "scriptlet" | "extension";
type Background = "another tab" | "a minimized window" | "another window focused";

test.skip(process.platform !== "win32", "Drives Windows' own media controls.");

/** Headers passed between the browser and the dev server: what media range requests need. */
const FORWARDED_REQUEST_HEADERS = ["range", "accept"];
const FORWARDED_RESPONSE_HEADERS = ["content-type", "content-range", "accept-ranges"];

/** Vite's client API as no-ops, for the modules that import it (HMR, CSS). */
const VITE_CLIENT_STUB = `
const noop = () => {};
export const createHotContext = () => ({
  data: {}, accept: noop, acceptExports: noop, dispose: noop, prune: noop,
  decline: noop, invalidate: noop, on: noop, off: noop, send: noop,
});
export const updateStyle = (id, css) => {
  const style = document.createElement("style");
  style.dataset.viteDevId = id;
  style.textContent = css;
  document.head.append(style);
};
export const removeStyle = noop;
export const injectQuery = (url) => url;
export class ErrorOverlay extends HTMLElement {}
`;

/**
 * Serves the demo as youtube.com, where the extension's content scripts run,
 * from the dev server.
 */
async function serveDemo({ url, headers }: RoutedRequest): Promise<RoutedResponse> {
  const script = (body = "") => ({
    status: 200,
    headers: { "content-type": "text/javascript" },
    body: Buffer.from(body),
  });
  // The extension brings the widget: drop the demo's scriptlet copy.
  if (url.pathname === "/user-video-autoresume.js") return script();
  // Vite's live-reload client can't reach its server from youtube.com: when it
  // gives up, it reloads the page, mid-test. Nothing changes during a run.
  if (url.pathname === "/@vite/client") return script(VITE_CLIENT_STUB);

  const response = await fetch(`${BASE_URL}${url.pathname}${url.search}`, {
    headers: Object.fromEntries(
      Object.entries(headers).filter(([name]) =>
        FORWARDED_REQUEST_HEADERS.includes(name.toLowerCase()),
      ),
    ),
    signal: AbortSignal.timeout(10_000),
  });
  return {
    status: response.status,
    headers: Object.fromEntries(
      [...response.headers].filter(([name]) => FORWARDED_RESPONSE_HEADERS.includes(name)),
    ),
    body: Buffer.from(await response.arrayBuffer()),
  };
}

/** The demo, playing, with its Media Session titled uniquely so the OS controls find it. */
async function openDemo(browser: RealBrowser, variant: Variant): Promise<RealPage> {
  const page = await browser.firstPage();

  if (variant === "extension") {
    await test.step("serve the demo as youtube.com", () => page.route(YOUTUBE, serveDemo));
  }

  await test.step("load the demo", () =>
    page.goto(`${variant === "extension" ? YOUTUBE : BASE_URL}/demo/`));
  await test.step("wait for the widget and playback", async () => {
    // The widget renders in a shadow root.
    await page.waitFor(
      () =>
        [...document.querySelectorAll("*")].some((el) =>
          el.shadowRoot?.querySelector(".status-text"),
        ),
      undefined,
      { message: "the widget to mount" },
    );
    await expectPlaying(page);
  });

  await test.step("unmute and focus the window", async () => {
    // Unmuted, as on YouTube, which takes user activation, as from a click.
    await page.withUserGesture(() => {
      document.querySelector("video")!.muted = false;
    });
    await page.activate();
    await expect
      .poll(() => page.pageState(), { message: "the window to get the OS focus" })
      .toEqual({ visibility: "visible", focused: true });
  });

  const title = `vpa-e2e-${variant}-${Date.now()}`;
  await test.step("wait for Windows to list the media session", async () => {
    await page.evaluate((title) => {
      navigator.mediaSession.metadata = new MediaMetadata({ title });
    }, title);
    await expect
      .poll(async () => (await os.sessions()).find((session) => session.title === title)?.status, {
        message: "Windows to list the page's media session",
        timeout: 15_000,
      })
      .toBe("Playing");
  });

  sessionTitles.set(page, title);
  return page;
}

const sessionTitles = new WeakMap<RealPage, string>();
const titleOf = (page: RealPage) => sessionTitles.get(page)!;

const playerState = (page: RealPage) =>
  page.evaluate(() => document.querySelector('[data-testid="player-state"]')!.textContent);
const stat = (page: RealPage, name: string) =>
  page.evaluate(
    (name) => document.querySelector(`[data-testid="stat-${name}"]`)!.textContent,
    name,
  );
const lastPause = (page: RealPage) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="log"] li')]
      .map((item) => item.textContent ?? "")
      .find((text) => text.includes("Paused")),
  );
const force = (page: RealPage, action: "prompt" | "external") =>
  page.evaluate((action) => {
    (document.querySelector(`[data-testid="force-${action}"]`) as HTMLButtonElement).click();
  }, action);

async function expectPlaying(page: RealPage, timeout = 10_000): Promise<void> {
  await expect.poll(() => playerState(page), { timeout }).toBe("Playing");
}

/** Paused, and still paused a while later: the widget left the pause alone. */
async function expectStaysPaused(page: RealPage, forMs = 2_500): Promise<void> {
  await expect.poll(() => playerState(page)).toBe("Paused");
  await sleep(forMs);
  expect(await playerState(page)).toBe("Paused");
  expect(await stat(page, "auto-resumes")).toBe("0");
}

/** Presses the keyboard media key, once Windows sends media keys to this page's session. */
async function pressMediaKey(page: RealPage): Promise<void> {
  const current = await os.current();
  test.skip(
    current?.title !== titleOf(page),
    `Media keys go to ${current?.app ?? "no app"} ("${current?.title}"), not to the test page.`,
  );
  await os.pressPlayPauseKey();
}

/** Puts the page in the background, really, and returns how to bring it back. */
async function sendToBackground(
  browser: RealBrowser,
  page: RealPage,
  background: Background,
): Promise<() => Promise<void>> {
  switch (background) {
    case "another tab": {
      const tab = await browser.openTab();
      await expect.poll(() => page.pageState()).toEqual({ visibility: "hidden", focused: false });
      return async () => {
        await browser.closeTarget(tab);
        await page.activate();
      };
    }
    case "a minimized window": {
      await page.minimize();
      await expect.poll(() => page.pageState()).toEqual({ visibility: "hidden", focused: false });
      return () => page.restore();
    }
    case "another window focused": {
      const window = await browser.openWindow();
      await expect.poll(() => page.pageState()).toEqual({ visibility: "visible", focused: false });
      return async () => {
        await browser.closeTarget(window);
        await page.activate();
      };
    }
  }
}

for (const variant of ["scriptlet", "extension"] as const) {
  test.describe(variant, () => {
    let browser: RealBrowser;
    let page: RealPage;

    test.skip(
      variant === "extension" && !existsSync(EXTENSION_DIR),
      "Run `bun run build:extension` first.",
    );

    test.beforeEach(async () => {
      // Relaunched if the browser dies or hangs while starting up; a setup that fails otherwise fails the test.
      ({ browser, result: page } = await RealBrowser.launchWith(
        variant === "extension" ? { extensionDir: EXTENSION_DIR } : {},
        (browser) => openDemo(browser, variant),
      ));
    });

    test.afterEach(async () => {
      await browser?.close();
    });

    test.describe("in a shown tab of the focused window", () => {
      test.beforeEach(async () => {
        await expect.poll(() => page.pageState()).toEqual({ visibility: "visible", focused: true });
      });

      test("a pause from the OS media panel (or a headset button) is left alone", async () => {
        await os.pause(titleOf(page));

        await expectStaysPaused(page);
        expect(await lastPause(page)).toContain("media-session");
      });

      test("a pause from the keyboard media key is left alone", async () => {
        await pressMediaKey(page);

        await expectStaysPaused(page);
        expect(await lastPause(page)).toContain("media-session");
      });

      test("the prompt is confirmed and playback resumes", async () => {
        await force(page, "prompt");

        await expectPlaying(page);
        await expect.poll(() => stat(page, "widget-confirms")).toBe("1");
      });

      test("a pause without a prompt is resumed", async () => {
        await force(page, "external");

        await expectPlaying(page);
        await expect.poll(() => stat(page, "auto-resumes")).toBe("1");
      });
    });

    for (const background of [
      "another tab",
      "a minimized window",
      "another window focused",
    ] as const) {
      test.describe(`behind ${background}`, () => {
        test("the prompt is confirmed and playback resumes", async () => {
          await sendToBackground(browser, page, background);

          await force(page, "prompt");

          await expectPlaying(page);
          await expect.poll(() => stat(page, "widget-confirms")).toBe("1");
          // Still in the background: no need to come back for it.
          expect((await page.pageState()).focused).toBe(false);
        });

        test("a pause from the OS media panel is left alone, also once back", async () => {
          const bringBack = await sendToBackground(browser, page, background);

          await os.pause(titleOf(page));
          await expectStaysPaused(page);

          await bringBack();
          await expect
            .poll(() => page.pageState())
            .toEqual({ visibility: "visible", focused: true });
          await expectStaysPaused(page);
        });

        test("a pause from the keyboard media key is left alone, also once back", async () => {
          const bringBack = await sendToBackground(browser, page, background);

          await pressMediaKey(page);
          await expectStaysPaused(page);

          await bringBack();
          await expect
            .poll(() => page.pageState())
            .toEqual({ visibility: "visible", focused: true });
          await expectStaysPaused(page);
        });

        test("a pause without a prompt is left alone, also once back", async () => {
          const bringBack = await sendToBackground(browser, page, background);

          await force(page, "external");
          await expectStaysPaused(page);

          await bringBack();
          await expect
            .poll(() => page.pageState())
            .toEqual({ visibility: "visible", focused: true });
          await expectStaysPaused(page);
        });
      });
    }
  });
}
