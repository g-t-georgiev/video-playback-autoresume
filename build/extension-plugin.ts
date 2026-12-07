import type { Plugin } from "vite-plus";
import { CONTENT_SCRIPT_FILE, createManifest, extensionTargets } from "./manifest";

/**
 * Splits the single content-script bundle into one unpacked extension folder per
 * target (`<outDir>/<target>/`), each with its own `manifest.json`.
 */
export function extensionPackages(): Plugin {
  return {
    name: "extension-packages",
    apply: "build",
    generateBundle(_options, bundle) {
      const entries = Object.values(bundle).filter(
        (output) => output.type === "chunk" && output.isEntry,
      );

      if (entries.length !== 1 || entries[0]?.type !== "chunk") {
        this.error(`Expected exactly one entry chunk, got ${entries.length}.`);
      }

      const { code, fileName } = entries[0];
      delete bundle[fileName];

      for (const target of extensionTargets) {
        this.emitFile({
          type: "asset",
          fileName: `${target}/${CONTENT_SCRIPT_FILE}`,
          source: code,
        });
        this.emitFile({
          type: "asset",
          fileName: `${target}/manifest.json`,
          source: `${JSON.stringify(createManifest(target), null, 2)}\n`,
        });
      }
    },
  };
}
