// @vitest-environment node
import { existsSync } from "node:fs";
import { extensionTargets } from "@vpa/extension-kit";
import { describe, expect, it } from "vite-plus/test";
import pkg from "../package.json" with { type: "json" };
import { autoresumeManifest, iconMasters } from "./manifest";

describe("autoresumeManifest", () => {
  it.each(extensionTargets)("declares the content scripts on YouTube for %s", (target) => {
    const manifest = autoresumeManifest(target);

    expect(manifest.version).toBe(pkg.version);
    expect(manifest.content_scripts).toEqual([
      {
        js: ["media-session.js"],
        matches: ["*://*.youtube.com/*"],
        run_at: "document_start",
        world: "MAIN",
      },
      expect.objectContaining({ js: ["content.js"], matches: ["*://*.youtube.com/*"] }),
    ]);
    expect(manifest.permissions).toEqual(["storage"]);
  });

  it.each(extensionTargets)("has a toolbar button and its background script for %s", (target) => {
    const manifest = autoresumeManifest(target);

    expect(manifest.action).toMatchObject({ default_title: "Video Playback Autoresume" });
    expect(JSON.stringify(manifest.background)).toContain("background.js");
  });

  it("requires Safari 18, the first with MAIN-world content scripts", () => {
    expect(autoresumeManifest("safari").browser_specific_settings).toEqual({
      safari: { strict_min_version: "18.0" },
    });
  });

  it("points at existing brand masters", () => {
    expect(existsSync(iconMasters.small)).toBe(true);
    expect(existsSync(iconMasters.large)).toBe(true);
  });
});
