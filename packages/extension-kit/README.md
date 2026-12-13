# @vpa/extension-kit

Builds an MV3 browser extension for every target from one Vite build: Chromium (Chrome, Edge,
Brave, Opera), Firefox and Safari. Used by the apps' `vite.config.ts` at build time (Node).

```ts
import { createManifest, extensionPackages, type ExtensionSpec } from "@vpa/extension-kit";

const spec: ExtensionSpec = {
  name: "My Extension",
  version: "1.0.0",
  description: "…",
  contentScripts: [{ matches: ["*://*.youtube.com/*"], js: ["content.js"] }],
  gecko: { id: "my-extension@example.com" },
};

extensionPackages({
  manifest: (target) => createManifest(target, spec),
  icons: { small: "assets/icon-small.svg", large: "assets/icon.svg" },
});
```

The plugin writes `<outDir>/<target>/` per target: every entry script, `manifest.json`
(with the Gecko ID for Firefox, minimum versions for Firefox and Safari: by default Firefox 140,
or 142 on Android, the first to read `data_collection_permissions`) and PNG icons in 16, 32,
48 and 128 px, rendered from the SVG masters (the small master for 16 and 32). Each target but
Safari is also packed as `<outDir>/<target>.zip`, ready for the Chrome Web Store and
addons.mozilla.org, and installable in Firefox. Safari installs from the Xcode app instead.

More scripts and static files go into every target too, e.g. for a popup:

```ts
extensionPackages({
  // …
  scripts: { "popup.js": "src/popup/main.ts" },
  files: { "popup.html": "src/popup/popup.html" },
});
```

Each of `scripts` is bundled on its own into a self-contained IIFE (a nested Vite build), since an
IIFE build has a single entry and extension scripts can't share chunks.

## Safari app

```sh
bash ../../packages/extension-kit/scripts/package-safari.sh "<App Name>" <bundle id> [extension dir]
```

Run from the app's directory on macOS with Xcode: converts the Safari build into an Xcode project,
builds it unsigned and ad-hoc signs it, giving `dist/safari/<App Name>.app` for local use.
