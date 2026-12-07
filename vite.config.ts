import { defineConfig, type UserConfig } from "vite-plus";
import { extensionPackages } from "./build/extension-plugin";

/**
 * Build modes:
 * - `scriptlet`: self-contained IIFE for Brave custom scriptlets → dist/scriptlet/
 * - `extension`: MV3 content script + manifests per browser → dist/extension/<target>/
 * Any other mode (e.g. `vp dev`) serves the demo page.
 */
const buildModes: Record<string, UserConfig["build"]> = {
  scriptlet: {
    outDir: "dist/scriptlet",
    lib: {
      entry: "src/entries/scriptlet.ts",
      formats: ["iife"],
      name: "VideoPlaybackAutoresume",
      fileName: () => "user-video-autoresume.js",
    },
  },
  extension: {
    outDir: "dist/extension",
    lib: {
      entry: "src/entries/content-script.ts",
      formats: ["iife"],
      name: "VideoPlaybackAutoresume",
      fileName: () => "content.js",
    },
  },
};

export default defineConfig(({ mode }) => ({
  publicDir: false,
  server: { open: "/demo/" },
  plugins: mode === "extension" ? [extensionPackages()] : [],
  build: {
    emptyOutDir: true,
    target: "es2022",
    // Keep output readable: scriptlets get pasted into browser settings and
    // extension stores review the shipped source.
    minify: false,
    ...buildModes[mode],
  },
  fmt: {
    ignorePatterns: ["dist/**", "node_modules/**", ".agent/**", ".claude/**"],
    // Editor-agnostic code style (replaces the former .vscode/settings.json).
    useTabs: false,
    tabWidth: 2,
    endOfLine: "lf",
    semi: true,
    singleQuote: false,
    printWidth: 100,
  },
  lint: {
    ignorePatterns: ["dist/**"],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
}));
