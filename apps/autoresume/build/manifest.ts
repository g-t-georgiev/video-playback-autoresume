import { fileURLToPath } from "node:url";
import {
  createManifest,
  type ExtensionSpec,
  type ExtensionTarget,
  type IconMasters,
} from "@vpa/extension-kit";
import pkg from "../package.json" with { type: "json" };

export const CONTENT_SCRIPT_FILE = "content.js";
export const MEDIA_SESSION_SCRIPT_FILE = "media-session.js";
export const BACKGROUND_SCRIPT_FILE = "background.js";

const YOUTUBE = ["*://*.youtube.com/*"];

export const extensionSpec: ExtensionSpec = {
  name: "Video Playback Autoresume",
  shortName: "Autoresume",
  version: pkg.version,
  description: pkg.description,
  // Saves the widget's on/off state and position. Shows no install-time warning.
  permissions: ["storage"],
  contentScripts: [
    // Before YouTube's scripts, in their JS world, to see their Media Session
    // handlers run (headset buttons send nothing else).
    {
      matches: YOUTUBE,
      js: [MEDIA_SESSION_SCRIPT_FILE],
      run_at: "document_start",
      world: "MAIN",
    },
    { matches: YOUTUBE, js: [CONTENT_SCRIPT_FILE], run_at: "document_idle" },
  ],
  // The toolbar button: a per-tab resume count, and a click to turn auto-resume on or off.
  background: BACKGROUND_SCRIPT_FILE,
  action: { title: "Video Playback Autoresume" },
  gecko: { id: "video-playback-autoresume@g-t-georgiev.github.io" },
  // Manifest `content_scripts.world` arrived in Safari 18 (Chromium 111, Firefox 128).
  safari: { minVersion: "18.0" },
};

/** Brand SVG masters the extension icons are rendered from. */
export const iconMasters: IconMasters = {
  small: fileURLToPath(new URL("../assets/brand/icon-small.svg", import.meta.url)),
  large: fileURLToPath(new URL("../assets/brand/icon.svg", import.meta.url)),
};

export const autoresumeManifest = (target: ExtensionTarget) =>
  createManifest(target, extensionSpec);
