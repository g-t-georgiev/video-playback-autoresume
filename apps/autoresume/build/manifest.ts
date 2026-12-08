import pkg from "../package.json" with { type: "json" };
import { manifestIcons } from "./icons";

/**
 * Extension targets. Chrome, Edge, Brave and Opera are all Chromium-based and share
 * one package. Firefox (Gecko) and Safari (WebKit) need their own manifest keys.
 */
export const extensionTargets = ["chromium", "firefox", "safari"] as const;
export type ExtensionTarget = (typeof extensionTargets)[number];

export const CONTENT_SCRIPT_FILE = "content.js";

const GECKO_ID = "video-playback-autoresume@g-t-georgiev.github.io";

export function createManifest(target: ExtensionTarget): Record<string, unknown> {
  const manifest: Record<string, unknown> = {
    manifest_version: 3,
    name: "Video Playback Autoresume",
    short_name: "Autoresume",
    version: pkg.version,
    description: pkg.description,
    icons: manifestIcons(),
    // Saves the widget's on/off state and position. Shows no install-time warning.
    permissions: ["storage"],
    content_scripts: [
      {
        matches: ["*://*.youtube.com/*"],
        js: [CONTENT_SCRIPT_FILE],
        run_at: "document_idle",
      },
    ],
  };

  if (target === "firefox") {
    manifest.browser_specific_settings = {
      gecko: {
        id: GECKO_ID,
        strict_min_version: "128.0",
        data_collection_permissions: { required: ["none"] },
      },
    };
  }

  if (target === "safari") {
    manifest.browser_specific_settings = {
      safari: { strict_min_version: "15.4" },
    };
  }

  return manifest;
}
