import { describe, expect, it } from "vite-plus/test";
import pkg from "../package.json" with { type: "json" };
import { createManifest, extensionTargets } from "./manifest";

describe("createManifest", () => {
  it.each(extensionTargets)("produces an MV3 manifest for %s", (target) => {
    const manifest = createManifest(target);

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.version).toBe(pkg.version);
    expect(manifest.content_scripts).toEqual([
      expect.objectContaining({ js: ["content.js"], matches: ["*://*.youtube.com/*"] }),
    ]);
    expect(manifest.permissions).toEqual(["storage"]);
  });

  it("adds a Gecko id only for Firefox", () => {
    expect(createManifest("firefox").browser_specific_settings).toHaveProperty("gecko.id");
    expect(createManifest("chromium").browser_specific_settings).toBeUndefined();
  });

  it("adds Safari settings only for Safari", () => {
    expect(createManifest("safari").browser_specific_settings).toHaveProperty("safari");
  });
});
