/**
 * `bun run store:screenshots`: renders the store listing screenshots into
 * store/screenshots/, at 1280 × 800 (the size addons.mozilla.org recommends).
 *
 * Starts `vp dev` on its own port, opens the demo page in Chromium and hides
 * the demo's test controls, so each image shows the player and the widget only.
 * Close-ups render at ZOOM times the pixel density and crop to the same size.
 *
 * Runs on Node (it strips the types itself): Playwright can hang under Bun on Windows.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "@playwright/test";

const PORT = 5193;
const DEMO_URL = `http://localhost:${PORT}/demo/`;
/** `?store` draws the demo's picture without its "Fake stream" label. */
const STORE_URL = `${DEMO_URL}?store`;
const OUT_DIR = fileURLToPath(new URL("../store/screenshots/", import.meta.url));
const SIZE = { width: 1280, height: 800 };

/** Leaves the brand, the player and the widget; hides the demo's own controls and text. */
const STORE_CSS = `
  .panel-column, .player-status, .hint, .page-header p, [data-testid="theme"] { display: none !important; }
  .layout { display: block !important; max-width: 1080px; margin-inline: auto; }
`;

type Theme = "dark" | "light";

interface Scene {
  file: string;
  theme: Theme;
  /** Top-left of a crop of SIZE / ZOOM CSS pixels, rendered at ZOOM× density. Omit for the whole page. */
  zoom?: (page: Page) => Promise<{ x: number; y: number }>;
  setUp: (page: Page) => Promise<void>;
}

/** Close-up magnification: 2.5× keeps the demo's clock out of the options close-up. */
const ZOOM = 2.5;
const crop = { width: SIZE.width / ZOOM, height: SIZE.height / ZOOM };

/** Top-left corner of a close-up crop centred on `selector`, kept inside the viewport. */
async function around(page: Page, selector: string, dx = 0, dy = 0) {
  const box = (await page.locator(selector).first().boundingBox())!;
  const x = box.x + box.width / 2 - crop.width / 2 + dx;
  const y = box.y + box.height / 2 - crop.height / 2 + dy;
  return {
    x: Math.min(Math.max(0, x), SIZE.width - crop.width),
    y: Math.min(Math.max(0, y), SIZE.height - crop.height),
  };
}

// The demo buttons that trigger each case are hidden by STORE_CSS, hence `dispatchEvent`.
const scenes: Scene[] = [
  {
    // YouTube's prompt was just answered: playback resumed, with the notification.
    file: "1-resumed.png",
    theme: "dark",
    setUp: async (page) => {
      await page.getByTestId("force-prompt").dispatchEvent("click");
      await page.locator(".toast").waitFor();
      await page.getByTestId("prompt").waitFor({ state: "detached" });
    },
  },
  {
    file: "2-options.png",
    theme: "dark",
    setUp: async (page) => {
      await page.getByTestId("force-external").dispatchEvent("click");
      await page.locator(".toast").waitFor();
      await page.locator(".toast-close").click();
      await page.locator(".status-menu-button").click();
      await page.locator(".status-menu-panel").waitFor();
    },
    zoom: (page) => around(page, ".status-menu-panel", -80, 60),
  },
  {
    file: "3-collapsed-light.png",
    theme: "light",
    setUp: async (page) => {
      await page.locator(".status-icon-button").click();
      await page.locator(".status-text").waitFor({ state: "hidden" });
    },
  },
];

async function render(browser: Browser, scene: Scene): Promise<void> {
  const context = await browser.newContext({
    viewport: SIZE,
    deviceScaleFactor: scene.zoom ? ZOOM : 1,
    colorScheme: scene.theme,
  });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();

  await page.goto(STORE_URL);
  await page.locator(".status-text").waitFor();
  // Before STORE_CSS, which hides this status.
  await page.getByTestId("player-state").filter({ hasText: "Playing" }).waitFor();
  await page.addStyleTag({ content: STORE_CSS });
  await scene.setUp(page);
  // Let the canvas move on from its first frames, and animations settle.
  await page.waitForTimeout(1_500);

  const path = `${OUT_DIR}${scene.file}`;
  if (scene.zoom) {
    const { x, y } = await scene.zoom(page);
    await page.screenshot({ path, clip: { x, y, ...crop } });
  } else {
    await page.screenshot({ path });
  }
  console.log(`  ${scene.file}`);
  await context.close();
}

async function waitForServer(): Promise<void> {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      if ((await fetch(DEMO_URL)).ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`The dev server didn't answer at ${DEMO_URL}.`);
}

// `bun run` puts node_modules/.bin on PATH, so `vp` resolves on every platform.
const server = spawn("vp", ["dev", "--port", String(PORT), "--strictPort", "--bypass-lock"], {
  env: { ...process.env, BROWSER: "none" },
  stdio: ["ignore", "ignore", "inherit"],
});

try {
  await waitForServer();
  mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  console.log(`Screenshots in ${OUT_DIR}`);
  for (const scene of scenes) await render(browser, scene);
  await browser.close();
} finally {
  // On Windows `vp.exe` runs the server in a child process, which outlives a plain kill.
  if (process.platform === "win32" && server.pid) {
    spawnSync("taskkill", ["/pid", String(server.pid), "/t", "/f"], { stdio: "ignore" });
  } else {
    server.kill();
  }
}
