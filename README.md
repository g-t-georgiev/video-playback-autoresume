<p align="center"><img src="apps/autoresume/assets/brand/icon.svg" width="96" alt="" /></p>

# Video Playback Autoresume

Automatically dismisses YouTube's _"Video paused. Continue watching?"_ prompt and resumes playback,
as a Brave scriptlet or a browser extension for Chromium browsers, Firefox and Safari.

**Firefox:** install it from [Firefox Add-ons](https://addons.mozilla.org/addon/video-playback-autoresume/).

This repository is a [Bun workspace](https://bun.sh/docs/install/workspaces) driven by
[Vite+](https://viteplus.dev) (`vp`):

| Package                                             | What it is                                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------------------- |
| [`apps/autoresume`](apps/autoresume/)               | The script: Brave scriptlet and MV3 extensions, demo page, tests             |
| [`apps/media-probe`](apps/media-probe/)             | Research tool (own releases): records who plays and pauses YouTube videos    |
| [`packages/dom`](packages/dom/)                     | DOM helpers: waiting for elements, visibility, focus, page activity          |
| [`packages/youtube`](packages/youtube/)             | YouTube knowledge: selectors, player videos, hosts, DOM fakes for tests      |
| [`packages/media-intent`](packages/media-intent/)   | Tells who plays and pauses media: media keys, user input, page code, console |
| [`packages/extension-kit`](packages/extension-kit/) | MV3 manifests, icons and packages per browser, and the Safari app            |
| [`tooling/lint`](tooling/lint/)                     | Custom Oxlint rules for this repository (`project/double-quotes`)            |

## Development

Requires [Bun](https://bun.sh). Vite+ is installed as a dev dependency.

```bash
bun install
bun run dev              # the autoresume demo page at /demo/
bun run build            # build every package (vp run -r build)
bun run check            # format + lint + type check, whole repository
bun run fix              # auto-fix formatting and lint
bun run test             # unit tests of every package (vp run -r test)
bun run test:e2e         # e2e tests of every package
bun run test:all         # unit + e2e
```

Package-specific commands are in each package's README; run them in its directory, or from the
root with `vp run -F <package dir> <script>` (e.g. `vp run -F ./apps/autoresume demo:watch`).

Code style lives in the `fmt` and `lint` blocks of the root `vite.config.ts` (plus
`.editorconfig`), which apply to every package, every editor and `bun run check`; packages only
configure build, dev server and tests. Strings use double quotes, enforced by the formatter and the
custom `project/double-quotes` rule in `tooling/lint/plugin.ts`. The same conventions are spelled
out for AI agents in `.claude/rules/` and `.agent/rules/`. For VS Code, install the recommended
Vite+ extension pack and enable format on save in your user settings.

TypeScript settings are shared through `tsconfig.base.json`; each package extends it.

Line endings are always LF (enforced by `.gitattributes`), regardless of `core.autocrlf`.

## CI

`.github/workflows/ci.yml` runs on pull requests and pushes to `dev` and `main`:

| Job          | Runner  | Does                                                                                    |
| ------------ | ------- | --------------------------------------------------------------------------------------- |
| `changes`    | Ubuntu  | Decides which of the jobs below this change needs                                       |
| `checks`     | Ubuntu  | `check`, unit tests, builds; uploads the app's `dist/` as an artifact                   |
| `e2e`        | Ubuntu  | Playwright: Chromium + WebKit demo suites and extension tests (browsers cached)         |
| `e2e-os`     | Windows | Real-OS suite: Windows' media controls and a really hidden/minimized/unfocused Chromium |
| `prerelease` | Ubuntu  | On `dev`, after `checks` and `e2e`: a `-dev.N` pre-release of each changed product      |
| `release`    | Ubuntu  | On `main`, after all the others: bumps, tags and publishes new versions (see Releases)  |

`.github/workflows/stores.yml` submits an extension release (`vX.Y.Z`) to Firefox Add-ons and
the Chrome Web Store. The `release` job starts it; see
[`apps/autoresume/store/README.md`](apps/autoresume/store/README.md).

The repository is private, so every job spends the account's Actions minutes, and Windows bills
2x Linux minutes. `changes` keeps the expensive jobs to the changes that need them:

- **Docs only** (`*.md`, `.agent/`, `.claude/`, `.vscode/`): nothing else runs.
- **`e2e-os`**: the script's source, build, demo and `e2e/os/`, the shared packages, and the
  toolchain (`package.json`, `bun.lock`, root configs, the workflow and `.github/actions/`).
- **Pushes to `dev`** (a PR just merged) skip `e2e-os`: the PR ran it on the same code.
- **Pushes to `main`, PRs into `main` (releases) and manual runs** (**Actions › CI › Run
  workflow**) run everything.

`e2e-os` also waits for `checks`, so a lint or unit-test failure doesn't spend Windows minutes. A
newer push cancels the run in progress for the same PR; pushes to `dev` and `main` queue instead,
so a (pre-)release never stops halfway. Every job
installs through `.github/actions/setup`, which restores Bun's package cache; Playwright's browsers
are cached on Linux and Windows. Artifacts are kept 2 days, only to debug failed runs; releases
carry the builds.

The **Safari app** is built only by hand: macOS runners bill 10x Linux minutes and are often busy
(a job can be cancelled after 15 minutes without one). Run **Actions › Safari app › Run
workflow** (`.github/workflows/safari.yml`), pick the `app`, and set `version`:

- `latest` (the default) packages that app's newest release and attaches the app to its GitHub
  Release, replacing an earlier upload: `video-playback-autoresume-vX.Y.Z-safari.zip` or
  `media-probe-vX.Y.Z-safari.zip`;
- a version such as `1.1.0` (a leading `v` is fine) does the same for that release;
- empty packages the app from the branch picked in "Use workflow from" and uploads it as a run
  artifact only, e.g. to try a change to the extension kit, the manifest or the icons.

If GitHub cancels it for lack of a runner, run it again.

After every push to `main` (a merged `dev` → `main` PR, or the `release` job's commit),
`.github/workflows/sync-dev.yml` brings `dev` up to date so GitHub doesn't report it as behind:
it fast-forwards `dev` to `main`, or merges `main` into `dev` if both have new commits, and fails
without pushing if that merge conflicts.

## Branching

- `main` is the release branch. It only receives changes through pull requests from `dev`, and
  the `release` job's `chore(release)` commit.
- `dev` is the integration branch.
- Feature branches are created from `dev` following
  [Conventional Branch](https://conventional-branch.github.io/) naming (`feat/…`, `fix/…`,
  `chore/…`) and merged back into `dev`.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/).

## Releases

Two products are released on their own, each with its version (its app's `package.json`), tags,
changelog and GitHub Releases. [`tooling/release/products.ts`](tooling/release/products.ts)
defines them:

| Product                   | Version from                    | Tags                 | Changelog                                                        | Assets                                     |
| ------------------------- | ------------------------------- | -------------------- | ---------------------------------------------------------------- | ------------------------------------------ |
| Video Playback Autoresume | `apps/autoresume/package.json`  | `vX.Y.Z`             | [`CHANGELOG.md`](CHANGELOG.md)                                   | Brave scriptlet, Chromium and Firefox zips |
| Media Intent Probe        | `apps/media-probe/package.json` | `media-probe-vX.Y.Z` | [`apps/media-probe/CHANGELOG.md`](apps/media-probe/CHANGELOG.md) | Userscript, Chromium and Firefox zips      |

A product's changes are the Conventional Commits since its last tag that touch its app or the
shared `packages/`. Internal scopes (`build`, `ci`, `e2e`, `release`, `test`) and the other
product's scopes are left out, and only features, fixes, performance and breaking changes are
listed. Changes with none of those (docs, CI, refactors) release nothing, not even a
pre-release. The bump follows from them: major for a breaking change (`feat!:` or a
`BREAKING CHANGE:` footer), minor for a `feat`, else patch. A product's first release keeps the version its
`package.json` already has.

Releasing is automatic:

1. **Merge a feature branch into `dev`.** CI's `prerelease` job publishes a GitHub pre-release
   of each product the merge changed, `vX.Y.Z-dev.N` or `media-probe-vX.Y.Z-dev.N` at the merged
   commit, built with that version. Nothing is committed.
2. **Merge `dev` into `main`** with a merge commit (e.g. `chore: merge dev into main`). After
   every job passes, the `release` job bumps each product with changes, writes its changelog
   section, builds, commits `chore(release): v1.2.0, media-probe-v0.3.0` to `main`, tags it and
   publishes the GitHub Releases (the extension's is marked Latest). It deletes those products'
   `-dev.N` pre-releases and runs sync-dev to bring `dev` along. A new extension version is then
   submitted to the browser stores for review (`stores.yml`), with its changelog section as the
   Firefox release notes.
3. Optionally, attach a Safari app: run the Safari app workflow for the app, with `version` left
   at `latest` (see CI).

To see what the next merge into `main` would release, run `bun run release` on `dev`: it prints
each product's next version and changelog section, and writes nothing. If a changelog entry needs
rewording, edit the commit's message before it lands on `dev`, or the changelog afterwards (then run
`stores.yml` with `listing-only` to update the Firefox release notes).

## License

[MIT](LICENSE)
