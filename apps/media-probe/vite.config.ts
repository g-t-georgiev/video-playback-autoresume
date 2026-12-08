import { extensionPackages } from "@vpa/extension-kit";
import { defineConfig, type UserConfig } from "vite-plus";
import {
  extensionLib,
  iconMasters,
  probeManifest,
  targets,
  USERSCRIPT_BANNER,
  userscriptLib,
} from "./build/targets";

/**
 * Build modes:
 * - `userscript`: the probe as one IIFE with a userscript header → dist/userscript/
 * - `extension`: MV3 extension (page-world probe + popup) per browser → dist/extension/<target>/
 */
const buildModes: Record<string, UserConfig["build"]> = {
  userscript: {
    outDir: "dist/userscript",
    lib: userscriptLib,
    rolldownOptions: { output: { banner: USERSCRIPT_BANNER } },
  },
  extension: { outDir: "dist/extension", lib: extensionLib },
};

export default defineConfig(({ mode }) => ({
  publicDir: false,
  plugins:
    mode === "extension"
      ? [
          extensionPackages({
            manifest: probeManifest,
            icons: iconMasters,
            targets,
            scripts: { "popup.js": "src/popup/main.ts" },
            files: { "popup.html": "src/popup/popup.html", "popup.css": "src/popup/popup.css" },
          }),
        ]
      : [],
  build: {
    emptyOutDir: true,
    target: "es2022",
    // Readable output: it's pasted into userscript managers, and its stack frame
    // names (`mediaIntent*`) must survive for the call tracer.
    minify: false,
    ...buildModes[mode],
  },
  test: {
    environment: "happy-dom",
    include: ["src/**/*.test.ts", "build/**/*.test.ts"],
    restoreMocks: true,
  },
}));
