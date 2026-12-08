import { defineConfig } from "vite-plus";

/**
 * Workspace root: formatting and lint rules shared by every package (`vp check`
 * always uses these, even when run inside a package). Build, dev server and
 * test settings live in each package's own vite.config.ts.
 */
export default defineConfig({
  // A bare `vp dev`/`vp build` at the root targets the main app.
  defaultPackage: "./apps/autoresume",
  fmt: {
    ignorePatterns: [
      "**/dist/**",
      "**/node_modules/**",
      "**/test-results/**",
      "**/playwright-report/**",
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
    ignorePatterns: ["**/dist/**", "**/test-results/**", "**/playwright-report/**"],
    jsPlugins: ["./tooling/lint/plugin.ts"],
    rules: {
      // Double quotes everywhere; single quotes only to avoid escaping a double quote.
      "project/double-quotes": "error",
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
});
