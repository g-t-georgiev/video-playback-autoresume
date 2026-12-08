import { fileURLToPath } from "node:url";
import {
  createManifest,
  type ExtensionSpec,
  type ExtensionTarget,
  type IconMasters,
} from "@vpa/extension-kit";
import pkg from "../package.json" with { type: "json" };

export const CONTENT_SCRIPT_FILE = "content.js";

export const extensionSpec: ExtensionSpec = {
  name: "Video Playback Autoresume",
  shortName: "Autoresume",
  version: pkg.version,
  description: pkg.description,
  // Saves the widget's on/off state and position. Shows no install-time warning.
  permissions: ["storage"],
  contentScripts: [
    {
      matches: ["*://*.youtube.com/*"],
      js: [CONTENT_SCRIPT_FILE],
      run_at: "document_idle",
    },
  ],
  gecko: { id: "video-playback-autoresume@g-t-georgiev.github.io" },
};

/** Brand SVG masters the extension icons are rendered from. */
export const iconMasters: IconMasters = {
  small: fileURLToPath(new URL("../assets/brand/icon-small.svg", import.meta.url)),
  large: fileURLToPath(new URL("../assets/brand/icon.svg", import.meta.url)),
};

export const autoresumeManifest = (target: ExtensionTarget) =>
  createManifest(target, extensionSpec);
