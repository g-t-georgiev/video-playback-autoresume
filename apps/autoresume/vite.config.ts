import { defineConfig, type UserConfig } from "vite-plus";
import { extensionPackages } from "@vpa/extension-kit";
import { demoMediaServer } from "./build/demo-media-plugin";
import {
  autoresumeManifest,
  BACKGROUND_SCRIPT_FILE,
  iconMasters,
  MEDIA_SESSION_SCRIPT_FILE,
} from "./build/manifest";
import { scriptletDevServer } from "./build/scriptlet-dev-plugin";
import { contentScriptLib, scriptletLib } from "./build/targets";

/**
 * Build modes:
 * - `scriptlet`: self-contained IIFE for Brave custom scriptlets → dist/scriptlet/
 * - `extension`: MV3 content scripts (widget + page-world Media Session relay),
 *   the toolbar button's background script
 *   and manifests per browser → dist/extension/<target>/
 * Any other mode (e.g. `vp dev`) serves the demo page with the scriptlet IIFE,
 * bundled in memory, or read from dist/ when DEMO_SCRIPTLET=dist (`bun run demo:watch`).
 */
const scriptletFromDist = process.env.DEMO_SCRIPTLET === "dist";

const buildModes: Record<string, UserConfig["build"]> = {
  scriptlet: { outDir: "dist/scriptlet", lib: scriptletLib },
  extension: { outDir: "dist/extension", lib: contentScriptLib },
};

export default defineConfig(({ mode }) => ({
  publicDir: false,
  server: { open: process.env.CI ? false : "/demo/" },
  plugins:
    mode === "extension"
      ? [
          extensionPackages({
            manifest: autoresumeManifest,
            icons: iconMasters,
            scripts: {
              [MEDIA_SESSION_SCRIPT_FILE]: "src/entries/media-session.ts",
              [BACKGROUND_SCRIPT_FILE]: "src/entries/background.ts",
            },
          }),
        ]
      : [scriptletDevServer({ fromDist: scriptletFromDist }), demoMediaServer()],
  build: {
    emptyOutDir: true,
    target: "es2022",
    // Keep output readable: scriptlets get pasted into browser settings and
    // extension stores review the shipped source.
    minify: false,
    ...buildModes[mode],
  },
  test: {
    environment: "happy-dom",
    include: ["src/**/*.test.ts", "build/**/*.test.ts"],
    restoreMocks: true,
  },
}));
