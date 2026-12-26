# Store publishing

How a release of the extension gets to the browser stores, and the one-time setup.

## How it works

When `dev` is merged into `main`, CI's `release` job tags each product with changes. If that
includes the extension (`vX.Y.Z`), it starts
[`.github/workflows/stores.yml`](../../../.github/workflows/stores.yml) with the tag. That
workflow builds the extension from the tag and:

- **Firefox Add-ons:** `web-ext sign --channel=listed` uploads `dist/extension/firefox` with the
  repository's source at that tag (reviewers need it: the add-on is bundled by Vite), and submits
  it for review without waiting. Then [`sync-firefox.ts`](sync-firefox.ts) sets the listing from
  [`firefox-amo.md`](firefox-amo.md) and [`firefox-amo.json`](firefox-amo.json) (including the GitHub Sponsors link), and the new
  version's license, compatibility, release notes (its section of the root `CHANGELOG.md`) and
  notes to reviewer.
- **Chrome Web Store:** [`publish-chrome.ts`](publish-chrome.ts) uploads
  `dist/extension/chromium.zip` and submits it for review. The extension isn't on the Chrome Web
  Store yet: see [`chrome-web-store.md`](chrome-web-store.md).

A store whose secrets aren't set is skipped with a notice. The Media Intent Probe and the `-dev.N`
pre-releases never go to a store.

## Firefox Add-ons setup

1. Sign in to <https://addons.mozilla.org/developers/addon/api/key/> with the account that owns
   the add-on, and generate API credentials: a JWT issuer (`user:…`) and a JWT secret.
2. From the repository folder, store them as secrets. Each command asks for its value, so it
   stays out of the shell history:

   ```sh
   gh secret set AMO_API_KEY
   gh secret set AMO_API_SECRET
   ```

   `AMO_API_KEY` is the JWT issuer, `AMO_API_SECRET` the JWT secret.

## By hand

From **Actions › Stores › Run workflow** (on `main`), with a `tag` such as `v1.2.0`:

- As is, it submits that release to the stores, e.g. when a run failed. AMO refuses a version it
  already has.
- With **listing-only**, it builds nothing and uploads no version: it updates the Firefox listing
  and that version's notes from `main`'s latest texts, e.g. after editing `firefox-amo.md` or
  rewording the changelog. This also works for releases made before the stores were automated.

Or from a terminal: `gh workflow run stores.yml --ref main -f tag=v1.2.0 -f listing-only=true`.

## What stays manual

- Firefox: the support site (AMO's API can't set it) and the screenshots, from the table in
  `firefox-amo.md`.
- Chrome: the first upload and everything on the listing, see `chrome-web-store.md`.
