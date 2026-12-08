import { describe, expect, it } from "vite-plus/test";
import { manifestIcons } from "./icons.ts";
import { createManifest, type ExtensionSpec } from "./manifest.ts";
import { extensionTargets } from "./targets.ts";

const spec: ExtensionSpec = {
  name: "Test Extension",
  version: "1.2.3",
  description: "For tests.",
  permissions: ["storage"],
  contentScripts: [{ matches: ["*://*.example.com/*"], js: ["content.js"] }],
  gecko: { id: "test@example.com" },
};

describe("createManifest", () => {
  it.each(extensionTargets)("produces an MV3 manifest for %s", (target) => {
    const manifest = createManifest(target, spec);

    expect(manifest).toMatchObject({
      manifest_version: 3,
      name: "Test Extension",
      version: "1.2.3",
      permissions: ["storage"],
      content_scripts: spec.contentScripts,
      icons: manifestIcons(),
    });
    expect(manifest).not.toHaveProperty("short_name");
  });

  it("adds a Gecko id only for Firefox", () => {
    expect(createManifest("firefox", spec).browser_specific_settings).toEqual({
      gecko: {
        id: "test@example.com",
        strict_min_version: "128.0",
        data_collection_permissions: { required: ["none"] },
      },
    });
    expect(createManifest("chromium", spec).browser_specific_settings).toBeUndefined();
  });

  it("adds Safari settings only for Safari", () => {
    expect(createManifest("safari", spec).browser_specific_settings).toEqual({
      safari: { strict_min_version: "15.4" },
    });
  });

  it("takes extra keys and minimum versions", () => {
    const manifest = createManifest("firefox", {
      ...spec,
      shortName: "Test",
      gecko: { id: "test@example.com", minVersion: "130.0" },
      extra: { action: { default_popup: "popup.html" } },
    });

    expect(manifest).toMatchObject({
      short_name: "Test",
      action: { default_popup: "popup.html" },
      browser_specific_settings: { gecko: { strict_min_version: "130.0" } },
    });
  });
});
