import { manifestIcons } from "./icons.ts";
import type { ExtensionTarget } from "./targets.ts";

export interface ContentScript {
  matches: string[];
  js: string[];
  run_at?: "document_start" | "document_end" | "document_idle";
  /** `MAIN` runs in the page's own JS world (Chromium 111+, Firefox 128+). */
  world?: "ISOLATED" | "MAIN";
  all_frames?: boolean;
}

/** What an extension declares, independent of the browser. */
export interface ExtensionSpec {
  name: string;
  shortName?: string;
  version: string;
  description: string;
  permissions?: string[];
  contentScripts: ContentScript[];
  /** Firefox add-on ID (required by Firefox for MV3) and minimum version. */
  gecko: { id: string; minVersion?: string };
  safari?: { minVersion?: string };
  /** Any other manifest keys, e.g. `action` for a popup. */
  extra?: Record<string, unknown>;
}

/** An MV3 manifest for `target`, with the PNG icons `extensionPackages()` renders. */
export function createManifest(
  target: ExtensionTarget,
  spec: ExtensionSpec,
): Record<string, unknown> {
  const manifest: Record<string, unknown> = {
    manifest_version: 3,
    name: spec.name,
    ...(spec.shortName && { short_name: spec.shortName }),
    ...manifestVersion(target, spec.version),
    description: spec.description,
    icons: manifestIcons(),
    ...(spec.permissions && { permissions: spec.permissions }),
    content_scripts: spec.contentScripts,
    ...spec.extra,
  };

  if (target === "firefox") {
    manifest.browser_specific_settings = {
      gecko: {
        id: spec.gecko.id,
        strict_min_version: spec.gecko.minVersion ?? "128.0",
        data_collection_permissions: { required: ["none"] },
      },
    };
  }

  if (target === "safari") {
    manifest.browser_specific_settings = {
      safari: { strict_min_version: spec.safari?.minVersion ?? "15.4" },
    };
  }

  return manifest;
}

/**
 * Browsers take only 1 to 4 dot-separated numbers as `version`. A pre-release
 * (`X.Y.Z-dev.N`) becomes `X.Y.Z.N`, with its own name in `version_name` where
 * it's shown (Chromium and Safari; Firefox doesn't support the key).
 */
function manifestVersion(target: ExtensionTarget, version: string): Record<string, string> {
  const prerelease = /^(\d+\.\d+\.\d+)-[a-z]+\.(\d+)$/.exec(version);
  if (!prerelease) return { version };

  const numeric = `${prerelease[1]}.${prerelease[2]}`;
  return target === "firefox" ? { version: numeric } : { version: numeric, version_name: version };
}
