import type { LibraryOptions } from "vite-plus";
import { CONTENT_SCRIPT_FILE } from "./manifest";

/** Global name Vite requires for IIFE libraries. The entries export nothing, so it stays unused. */
const IIFE_NAME = "VideoPlaybackAutoresume";

/** File name Brave expects for custom scriptlets (`user-*.js`). */
export const SCRIPTLET_FILE = "user-video-autoresume.js";

/** Brave custom scriptlet: a single self-contained IIFE. */
export const scriptletLib: LibraryOptions = {
  entry: "src/entries/scriptlet.ts",
  formats: ["iife"],
  name: IIFE_NAME,
  fileName: () => SCRIPTLET_FILE,
};

/** Extension content script: classic script, since MV3 content scripts can't be ES modules. */
export const contentScriptLib: LibraryOptions = {
  entry: "src/entries/content-script.ts",
  formats: ["iife"],
  name: IIFE_NAME,
  fileName: () => CONTENT_SCRIPT_FILE,
};
