/**
 * What gets released, and how: each product has its own version (its app's
 * package.json), tags, changelog and GitHub Releases.
 */

export type ProductId = "autoresume" | "media-probe";

export interface Asset {
  /** The build output, relative to the repository root. */
  path: string;
  /** Its name on the GitHub Release. */
  name: string;
}

export interface Product {
  id: ProductId;
  /** The app's folder: its package.json holds the version. */
  dir: string;
  /** Tags are `<tagPrefix>X.Y.Z`, pre-releases `<tagPrefix>X.Y.Z-dev.N`. */
  tagPrefix: string;
  /** A GitHub Release's title is this and the version. */
  titlePrefix: string;
  changelog: string;
  /** The paragraph under a new changelog's title. */
  intro: string;
  /**
   * What ships in it: a commit counts toward the product when it touches one of these.
   * The shared packages are bundled into both apps.
   */
  paths: string[];
  /** Scopes of the other product (and its demo page), left out of this one's notes. */
  hiddenScopes: string[];
  /** The GitHub Release that's marked "Latest": the extension's, not the research tool's. */
  latest: boolean;
  assets(version: string): Asset[];
}

const SEMVER_LINK = "[Semantic Versioning](https://semver.org)";

export const PRODUCTS: readonly Product[] = [
  {
    id: "autoresume",
    dir: "apps/autoresume",
    tagPrefix: "v",
    titlePrefix: "v",
    changelog: "CHANGELOG.md",
    intro:
      `All notable changes to Video Playback Autoresume. Versions follow ${SEMVER_LINK};\n` +
      "each one is tagged `vX.Y.Z` and published as a GitHub Release.",
    paths: ["apps/autoresume", "packages"],
    hiddenScopes: ["media-probe", "demo"],
    latest: true,
    assets: (version) => {
      const name = `video-playback-autoresume-v${version}`;
      return [
        {
          path: "apps/autoresume/dist/scriptlet/user-video-autoresume.js",
          name: "user-video-autoresume.js",
        },
        { path: "apps/autoresume/dist/extension/chromium.zip", name: `${name}-chromium.zip` },
        { path: "apps/autoresume/dist/extension/firefox.zip", name: `${name}-firefox.zip` },
      ];
    },
  },
  {
    id: "media-probe",
    dir: "apps/media-probe",
    tagPrefix: "media-probe-v",
    titlePrefix: "Media Intent Probe v",
    changelog: "apps/media-probe/CHANGELOG.md",
    intro:
      `All notable changes to the Media Intent Probe. Versions follow ${SEMVER_LINK};\n` +
      "each one is tagged `media-probe-vX.Y.Z` and published as a GitHub Release.",
    paths: ["apps/media-probe", "packages"],
    hiddenScopes: ["autoresume", "demo", "widget"],
    latest: false,
    assets: (version) => {
      const name = `media-probe-v${version}`;
      return [
        {
          path: "apps/media-probe/dist/userscript/media-probe.user.js",
          name: "media-probe.user.js",
        },
        { path: "apps/media-probe/dist/extension/chromium.zip", name: `${name}-chromium.zip` },
        { path: "apps/media-probe/dist/extension/firefox.zip", name: `${name}-firefox.zip` },
      ];
    },
  },
];

export function product(id: string): Product {
  const found = PRODUCTS.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`Unknown product: ${id} (${PRODUCTS.map((p) => p.id).join(", ")})`);
  return found;
}
