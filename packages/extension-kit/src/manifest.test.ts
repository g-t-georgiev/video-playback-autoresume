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

  it.each(extensionTargets)("gives a pre-release a numeric version for %s", (target) => {
    const manifest = createManifest(target, { ...spec, version: "1.3.0-dev.4" });

    expect(manifest.version).toBe("1.3.0.4");
    if (target === "firefox") expect(manifest).not.toHaveProperty("version_name");
    else expect(manifest.version_name).toBe("1.3.0-dev.4");
  });

  it("adds Gecko settings only for Firefox", () => {
    expect(createManifest("firefox", spec).browser_specific_settings).toEqual({
      gecko: {
        id: "test@example.com",
        // The first versions that support `data_collection_permissions`, so AMO doesn't warn.
        strict_min_version: "140.0",
        data_collection_permissions: { required: ["none"] },
      },
      gecko_android: { strict_min_version: "142.0" },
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
      gecko: { id: "test@example.com", minVersion: "141.0", androidMinVersion: "143.0" },
      extra: { action: { default_popup: "popup.html" } },
    });

    expect(manifest).toMatchObject({
      short_name: "Test",
      action: { default_popup: "popup.html" },
      browser_specific_settings: {
        gecko: { strict_min_version: "141.0" },
        gecko_android: { strict_min_version: "143.0" },
      },
    });
  });

  it("has no background script or toolbar button unless asked", () => {
    const manifest = createManifest("chromium", spec);

    expect(manifest).not.toHaveProperty("background");
    expect(manifest).not.toHaveProperty("action");
  });

  it("declares the background script the way each browser runs it", () => {
    const withBackground = { ...spec, background: "background.js" };

    expect(createManifest("chromium", withBackground).background).toEqual({
      service_worker: "background.js",
    });
    expect(createManifest("firefox", withBackground).background).toEqual({
      scripts: ["background.js"],
    });
    expect(createManifest("safari", withBackground).background).toEqual({
      scripts: ["background.js"],
      persistent: false,
    });
  });

  it.each(extensionTargets)("adds a toolbar button with the icons for %s", (target) => {
    expect(createManifest(target, { ...spec, action: { title: "Test" } }).action).toEqual({
      default_title: "Test",
      default_icon: manifestIcons(),
    });
  });
});
