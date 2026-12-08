import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build, type Plugin } from "vite-plus";
import { iconPath, renderIcons, type IconMasters } from "./icons.ts";
import { extensionTargets, type ExtensionTarget } from "./targets.ts";
import { zip } from "./zip.ts";

export interface ExtensionPackagesOptions {
  /** The manifest for each target, e.g. from `createManifest(target, spec)`. */
  manifest: (target: ExtensionTarget) => Record<string, unknown>;
  icons: IconMasters;
  targets?: readonly ExtensionTarget[];
  /**
   * More classic scripts, as `{ "popup.js": "src/popup/main.ts" }`. Each is
   * bundled on its own into a self-contained IIFE: an IIFE build has a single
   * entry, and content scripts and extension pages can't share chunks anyway.
   */
  scripts?: Record<string, string>;
  /** Files copied as they are, as `{ "popup.html": "src/popup/popup.html" }`. */
  files?: Record<string, string>;
}

/** Bundles `entry` into one IIFE, readable (unminified) like the main build. */
async function bundleScript(entry: string, root: string): Promise<string> {
  const result = await build({
    configFile: false,
    root,
    logLevel: "warn",
    build: {
      write: false,
      minify: false,
      target: "es2022",
      lib: { entry: resolve(root, entry), formats: ["iife"], name: "ExtensionScript" },
    },
  });
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((r) =>
    "output" in r ? r.output : [],
  );
  const chunk = outputs.find((output) => output.type === "chunk" && output.isEntry);
  if (chunk?.type !== "chunk") throw new Error(`No script was built from ${entry}.`);
  return chunk.code;
}

/**
 * Splits the build into one unpacked extension folder per target
 * (`<outDir>/<target>/`): every entry script, the extra `scripts` and `files`,
 * a `manifest.json` and PNG icons rendered from the SVG masters. Each folder
 * but Safari's is also packed as `<outDir>/<target>.zip`, for the stores and
 * for Firefox, which only installs an extension for good from an archive.
 */
export function extensionPackages({
  manifest,
  icons: masters,
  targets = extensionTargets,
  scripts = {},
  files = {},
}: ExtensionPackagesOptions): Plugin {
  let root = process.cwd();

  return {
    name: "extension-packages",
    apply: "build",
    configResolved(config) {
      root = config.root;
    },
    async generateBundle(_options, bundle) {
      const entries = Object.values(bundle).filter(
        (output) => output.type === "chunk" && output.isEntry,
      );

      if (entries.length === 0) this.error("Expected at least one entry chunk.");

      const sources = new Map<string, string | Uint8Array>();
      for (const entry of entries) {
        if (entry.type === "chunk") sources.set(entry.fileName, entry.code);
        delete bundle[entry.fileName];
      }
      for (const [fileName, entry] of Object.entries(scripts)) {
        sources.set(fileName, await bundleScript(entry, root));
      }
      for (const [fileName, path] of Object.entries(files)) {
        sources.set(fileName, new Uint8Array(readFileSync(resolve(root, path))));
      }
      for (const [size, png] of renderIcons(masters)) sources.set(iconPath(size), png);

      for (const target of targets) {
        const files = new Map(sources);
        files.set("manifest.json", `${JSON.stringify(manifest(target), null, 2)}\n`);
        for (const [fileName, source] of files) {
          this.emitFile({ type: "asset", fileName: `${target}/${fileName}`, source });
        }
        // Safari installs from the Xcode app (package-safari.sh), not an archive.
        if (target !== "safari") {
          this.emitFile({ type: "asset", fileName: `${target}.zip`, source: zip(files) });
        }
      }
    },
  };
}
