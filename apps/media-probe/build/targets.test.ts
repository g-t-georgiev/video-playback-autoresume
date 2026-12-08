// @vitest-environment node
import { existsSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { iconMasters, probeManifest, PROBE_FILE, targets, USERSCRIPT_BANNER } from "./targets";

describe("probe extension", () => {
  it.each(targets)("runs the probe in the page world at document start for %s", (target) => {
    expect(probeManifest(target).content_scripts).toEqual([
      expect.objectContaining({ js: [PROBE_FILE], run_at: "document_start", world: "MAIN" }),
    ]);
  });

  it("has a popup and can reach YouTube tabs", () => {
    expect(probeManifest("chromium")).toMatchObject({
      permissions: ["scripting"],
      host_permissions: expect.arrayContaining(["*://www.youtube.com/*"]),
      action: { default_popup: "popup.html" },
    });
  });

  it("requires Safari 18, the first with MAIN-world content scripts", () => {
    expect(targets).toContain("safari");
    expect(probeManifest("safari").browser_specific_settings).toEqual({
      safari: { strict_min_version: "18.0" },
    });
  });

  it("points at existing icon masters", () => {
    expect(existsSync(iconMasters.small) && existsSync(iconMasters.large)).toBe(true);
  });
});

describe("userscript banner", () => {
  it("runs at document-start in the page", () => {
    expect(USERSCRIPT_BANNER).toMatch(/^\/\/ ==UserScript==$/m);
    expect(USERSCRIPT_BANNER).toMatch(/@run-at\s+document-start/);
    expect(USERSCRIPT_BANNER).toMatch(/@grant\s+none/);
  });
});
