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
  projects: [{ name: "extension" }, { name: "userscript" }],
});
