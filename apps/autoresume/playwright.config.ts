import { defineConfig, devices } from "@playwright/test";

const PORT = 5180;
export const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  // The demo tests are timing-sensitive (500 ms resume delay); cap parallelism so a
  // busy machine doesn't starve the browsers.
  workers: process.env.CI ? 2 : "50%",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "scriptlet",
      testMatch: "demo.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Same suite in WebKit, the Safari engine (runs on Windows, Linux and macOS).
      name: "scriptlet-webkit",
      testMatch: "demo.spec.ts",
      use: { ...devices["Desktop Safari"] },
    },
    {
      // Headless browsers hide scrollbars, which hid a drag bug: fixed positions
      // are laid out inside a classic scrollbar, not across the whole window.
      name: "scriptlet-scrollbars",
      testMatch: "demo.spec.ts",
      grep: /dragged|follows the pointer/,
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
      },
    },
    {
      // Loads dist/extension/chromium; run `bun run build:extension` first.
      name: "extension",
      testMatch: "extension.spec.ts",
    },
    // A real, headed Chromium with Windows' own media controls (e2e/os/): takes
    // over the screen's focus and presses a system-wide media key, so it only
    // runs when asked, one test at a time: `bun run test:e2e:os`.
    ...(process.env.E2E_OS
      ? [{ name: "os", testMatch: "os/os.spec.ts", timeout: 60_000, retries: 1 }]
      : []),
  ],
  webServer: {
    // `--open` takes a path (`--open false` opened /false), so disable it the Vite way.
    command: `bun run dev --port ${PORT} --strictPort`,
    env: { BROWSER: "none" },
    url: `${BASE_URL}/demo/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
