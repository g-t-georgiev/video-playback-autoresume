import type { Plugin } from "vite-plus";
import { iconPath, renderIcons, type IconMasters } from "./icons.ts";
import { extensionTargets, type ExtensionTarget } from "./targets.ts";

export interface ExtensionPackagesOptions {
  /** The manifest for each target, e.g. from `createManifest(target, spec)`. */
  manifest: (target: ExtensionTarget) => Record<string, unknown>;
  icons: IconMasters;
  targets?: readonly ExtensionTarget[];
}

/**
 * Splits the build into one unpacked extension folder per target
 * (`<outDir>/<target>/`): every entry script, a `manifest.json` and PNG icons
 * rendered from the SVG masters.
 */
export function extensionPackages({
  manifest,
  icons: masters,
  targets = extensionTargets,
}: ExtensionPackagesOptions): Plugin {
  return {
    name: "extension-packages",
    apply: "build",
    generateBundle(_options, bundle) {
      const entries = Object.values(bundle).filter(
        (output) => output.type === "chunk" && output.isEntry,
      );

      if (entries.length === 0) this.error("Expected at least one entry chunk.");

      const icons = renderIcons(masters);

      for (const entry of entries) delete bundle[entry.fileName];

      for (const target of targets) {
        for (const [size, png] of icons) {
          this.emitFile({ type: "asset", fileName: `${target}/${iconPath(size)}`, source: png });
        }
        for (const entry of entries) {
          if (entry.type !== "chunk") continue;
          this.emitFile({
            type: "asset",
            fileName: `${target}/${entry.fileName}`,
            source: entry.code,
          });
        }
        this.emitFile({
          type: "asset",
          fileName: `${target}/manifest.json`,
          source: `${JSON.stringify(manifest(target), null, 2)}\n`,
        });
      }
    },
  };
}
