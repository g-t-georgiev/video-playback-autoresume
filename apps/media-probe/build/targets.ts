import { fileURLToPath } from "node:url";
import {
  createManifest,
  type ExtensionSpec,
  type ExtensionTarget,
  type IconMasters,
} from "@vpa/extension-kit";
import type { LibraryOptions } from "vite-plus";
import pkg from "../package.json" with { type: "json" };

const ENTRY = "src/main.ts";
/** Global name Vite requires for IIFE libraries. The entry exports nothing, so it stays unused. */
const IIFE_NAME = "MediaProbe";
const YOUTUBE = ["*://www.youtube.com/*", "*://m.youtube.com/*"];

export const PROBE_FILE = "probe.js";

/**
 * Every target runs `"world": "MAIN"` content scripts, which the probe needs:
 * Chromium 111+, Firefox 128+ and Safari 18+ (per MDN's compatibility data).
 */
export const targets: readonly ExtensionTarget[] = ["chromium", "firefox", "safari"];

export const extensionSpec: ExtensionSpec = {
  name: "Media Intent Probe",
  shortName: "Media probe",
  version: pkg.version,
  description: pkg.description,
  // The popup reads the probe's recordings from the YouTube tab's page world.
  permissions: ["scripting"],
  contentScripts: [
    // Before YouTube's scripts, in their JS world, to wrap their Media Session handlers.
    { matches: YOUTUBE, js: [PROBE_FILE], run_at: "document_start", world: "MAIN" },
  ],
  gecko: { id: "media-intent-probe@g-t-georgiev.github.io" },
  // Manifest `content_scripts.world` arrived in Safari 18.
  safari: { minVersion: "18.0" },
  extra: {
    host_permissions: YOUTUBE,
    action: { default_popup: "popup.html", default_title: "Media probe" },
  },
};

export const probeManifest = (target: ExtensionTarget) => createManifest(target, extensionSpec);

export const iconMasters: IconMasters = {
  small: fileURLToPath(new URL("../assets/icon-small.svg", import.meta.url)),
  large: fileURLToPath(new URL("../assets/icon.svg", import.meta.url)),
};

/** The page-world probe, for the extension. */
export const extensionLib: LibraryOptions = {
  entry: ENTRY,
  formats: ["iife"],
  name: IIFE_NAME,
  fileName: () => PROBE_FILE,
};

/** The same probe as a userscript (Tampermonkey, Violentmonkey) or Brave scriptlet. */
export const userscriptLib: LibraryOptions = {
  entry: ENTRY,
  formats: ["iife"],
  name: IIFE_NAME,
  fileName: () => "media-probe.user.js",
};

/** Userscript header: runs before YouTube's scripts, in the page's JS world. */
export const USERSCRIPT_BANNER = `// ==UserScript==
// @name         Media Intent Probe
// @description  ${pkg.description}
// @version      ${pkg.version}
// @match        https://www.youtube.com/*
// @match        https://m.youtube.com/*
// @run-at       document-start
// @grant        none
// @inject-into  page
// ==/UserScript==
`;
