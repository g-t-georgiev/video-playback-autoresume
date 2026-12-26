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
  /**
   * The background script's file. Chromium runs it as a service worker; Firefox,
   * which has no MV3 service workers, and Safari as a non-persistent event page.
   */
  background?: string;
  /**
   * A toolbar button, shown with the extension's icons. Firefox can only pin an
   * extension that has one; Chromium lists every extension anyway.
   */
  action?: { title: string };
  /** Firefox add-on ID (required by Firefox for MV3) and minimum versions. */
  gecko: { id: string; minVersion?: string; androidMinVersion?: string };
  safari?: { minVersion?: string };
  /** Any other manifest keys, e.g. `action` for a popup. */
  extra?: Record<string, unknown>;
}

/**
 * The first Firefox versions that read `data_collection_permissions`, which
 * addons.mozilla.org requires: 140 (an ESR) on desktop, 142 on Android. Older
 * ones would ignore the key, and AMO warns about a lower minimum.
 */
export const FIREFOX_MIN_VERSION = "140.0";
export const FIREFOX_ANDROID_MIN_VERSION = "142.0";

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
    ...(spec.background && { background: background(target, spec.background) }),
    ...(spec.action && {
      action: { default_title: spec.action.title, default_icon: manifestIcons() },
    }),
    ...spec.extra,
  };

  if (target === "firefox") {
    manifest.browser_specific_settings = {
      gecko: {
        id: spec.gecko.id,
        strict_min_version: spec.gecko.minVersion ?? FIREFOX_MIN_VERSION,
        data_collection_permissions: { required: ["none"] },
      },
      gecko_android: {
        strict_min_version: spec.gecko.androidMinVersion ?? FIREFOX_ANDROID_MIN_VERSION,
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

function background(target: ExtensionTarget, file: string): Record<string, unknown> {
  if (target === "chromium") return { service_worker: file };
  return target === "safari" ? { scripts: [file], persistent: false } : { scripts: [file] };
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
