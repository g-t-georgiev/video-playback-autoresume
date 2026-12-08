// @vitest-environment node
import { existsSync } from "node:fs";
import { extensionTargets } from "@vpa/extension-kit";
import { describe, expect, it } from "vite-plus/test";
import pkg from "../package.json" with { type: "json" };
import { autoresumeManifest, iconMasters } from "./manifest";

describe("autoresumeManifest", () => {
  it.each(extensionTargets)("declares the content script on YouTube for %s", (target) => {
    const manifest = autoresumeManifest(target);

    expect(manifest.version).toBe(pkg.version);
    expect(manifest.content_scripts).toEqual([
      expect.objectContaining({ js: ["content.js"], matches: ["*://*.youtube.com/*"] }),
    ]);
    expect(manifest.permissions).toEqual(["storage"]);
  });

  it("points at existing brand masters", () => {
    expect(existsSync(iconMasters.small)).toBe(true);
    expect(existsSync(iconMasters.large)).toBe(true);
  });
});
