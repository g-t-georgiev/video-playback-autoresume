import { defineConfig } from "@playwright/test";

/** Run `bun run build` first: the tests load dist/userscript and dist/extension/chromium. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: process.env.CI ? 2 : "50%",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "extension", use: { browserName: "chromium" } },
    // The popup is part of the extension only: popup.spec.ts.
    { name: "userscript", use: { browserName: "chromium" }, testIgnore: "popup.spec.ts" },
    // Safari's engine: the extension can't be loaded there, the userscript can.
    {
      name: "userscript-webkit",
      use: { browserName: "webkit" },
      testIgnore: "popup.spec.ts",
    },
  ],
});
