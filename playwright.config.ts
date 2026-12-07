import { defineConfig, devices } from "@playwright/test";

const PORT = 5180;
export const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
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
      // Loads dist/extension/chromium; run `bun run build:extension` first.
      name: "extension",
      testMatch: "extension.spec.ts",
    },
  ],
  webServer: {
    command: `bun run dev --port ${PORT} --strictPort --open false`,
    url: `${BASE_URL}/demo/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
