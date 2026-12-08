import { defineConfig, type UserConfig } from "vite-plus";
import { extensionPackages } from "./build/extension-plugin";
import { demoMediaServer } from "./build/demo-media-plugin";
import { scriptletDevServer } from "./build/scriptlet-dev-plugin";
import { contentScriptLib, scriptletLib } from "./build/targets";

/**
 * Build modes:
 * - `scriptlet`: self-contained IIFE for Brave custom scriptlets → dist/scriptlet/
 * - `extension`: MV3 content script + manifests per browser → dist/extension/<target>/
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
      ? [extensionPackages()]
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
    include: ["src/**/*.test.ts", "build/**/*.test.ts", "lint/**/*.test.ts"],
    restoreMocks: true,
  },
  fmt: {
    ignorePatterns: [
      "dist/**",
      "node_modules/**",
      "test-results/**",
      "playwright-report/**",
      ".agent/**",
      ".claude/**",
    ],
    // Editor-agnostic code style (replaces the former .vscode/settings.json).
    useTabs: false,
    tabWidth: 2,
    endOfLine: "lf",
    semi: true,
    singleQuote: false,
    printWidth: 100,
  },
  lint: {
    ignorePatterns: ["dist/**", "test-results/**", "playwright-report/**"],
    jsPlugins: ["./lint/plugin.ts"],
    rules: {
      // Double quotes everywhere; single quotes only to avoid escaping a double quote.
      "project/double-quotes": "error",
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
}));
