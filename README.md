<p align="center"><img src="apps/autoresume/assets/brand/icon.svg" width="96" alt="" /></p>

# Video Playback Autoresume

Automatically dismisses YouTube's _"Video paused. Continue watching?"_ prompt and resumes playback,
as a Brave scriptlet or a browser extension for Chromium browsers, Firefox and Safari.

This repository is a [Bun workspace](https://bun.sh/docs/install/workspaces) driven by
[Vite+](https://viteplus.dev) (`vp`):

| Package                                             | What it is                                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------------------- |
| [`apps/autoresume`](apps/autoresume/)               | The script: Brave scriptlet and MV3 extensions, demo page, tests             |
| [`apps/media-probe`](apps/media-probe/)             | Research tool (not released): records who plays and pauses YouTube videos    |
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

| Job       | Runner  | Does                                                                                    |
| --------- | ------- | --------------------------------------------------------------------------------------- |
| `changes` | Ubuntu  | Decides which of the jobs below this change needs                                       |
| `checks`  | Ubuntu  | `check`, unit tests, builds; uploads the app's `dist/` as an artifact                   |
| `e2e`     | Ubuntu  | Playwright: Chromium + WebKit demo suites and extension tests (browsers cached)         |
| `e2e-os`  | Windows | Real-OS suite: Windows' media controls and a really hidden/minimized/unfocused Chromium |
| `release` | Ubuntu  | On `main`, after all the others: tags and publishes a new version (see Releases)        |

The repository is private, so every job spends the account's Actions minutes, and Windows bills
2x Linux minutes. `changes` keeps the expensive jobs to the changes that need them:

- **Docs only** (`*.md`, `.agent/`, `.claude/`, `.vscode/`): nothing else runs.
- **`e2e-os`**: the script's source, build, demo and `e2e/os/`, the shared packages, and the
  toolchain (`package.json`, `bun.lock`, root configs, the workflow and `.github/actions/`).
- **Pushes to `dev`** (a PR just merged) skip `e2e-os`: the PR ran it on the same code.
- **Pushes to `main`, PRs into `main` (releases) and manual runs** (**Actions › CI › Run
  workflow**) run everything.

`e2e-os` also waits for `checks`, so a lint or unit-test failure doesn't spend Windows minutes. A newer push cancels the run in progress for the same branch or PR. Every job
installs through `.github/actions/setup`, which restores Bun's package cache; Playwright's browsers
are cached on Linux and Windows. Build artifacts are kept 14 days, failure reports 7.

The **Safari app** is built only by hand: macOS runners bill 10x Linux minutes and are often busy
(a job can be cancelled after 15 minutes without one). Run **Actions › Safari app › Run
workflow** (`.github/workflows/safari.yml`):

- with `release` empty, it packages the branch picked in "Use workflow from" and uploads the app
  as a run artifact, e.g. to try a change to the extension kit, the manifest or the icons;
- with `release` set to a tag (e.g. `v1.0.0`), it packages that tag and attaches
  `video-playback-autoresume-vX.Y.Z-safari.zip` to its GitHub Release, replacing an earlier one;
- `media-probe` also packages the media probe app, as a run artifact.

If GitHub cancels it for lack of a runner, run it again.

After every push to `main` (normally a merged `dev` → `main` release PR),
`.github/workflows/sync-dev.yml` brings `dev` up to date so GitHub doesn't report it as behind:
it fast-forwards `dev` to `main`, or merges `main` into `dev` if both have new commits, and fails
without pushing if that merge conflicts.

## Branching

- `main` is the release branch. It only receives changes through pull requests from `dev`.
- `dev` is the integration branch.
- Feature branches are created from `dev` following
  [Conventional Branch](https://conventional-branch.github.io/) naming (`feat/…`, `fix/…`,
  `chore/…`) and merged back into `dev`.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/).

## Releases

The version lives in `apps/autoresume/package.json`; the extension manifests and the Safari app
take it from there. [`CHANGELOG.md`](CHANGELOG.md) lists each version's features, fixes and
breaking changes, generated from the Conventional Commits (internal scopes such as `ci`, `e2e`,
`demo` and `media-probe` are left out). The media probe is a research tool and isn't released.

1. On an up-to-date `dev` with a clean working tree:

   ```sh
   bun run release --dry-run   # preview the version and its changelog section
   bun run release             # or: patch | minor | major | X.Y.Z
   ```

   With no argument it bumps by what the commits since the last tag call for: major for a
   breaking change (`feat!:` or a `BREAKING CHANGE:` footer), minor for a `feat`, else patch.
   Before the first tag, it releases the current version as is. It updates `package.json` and
   `CHANGELOG.md` and commits them as `chore(release): vX.Y.Z` (nothing is pushed or tagged).

2. Push `dev` and open the release PR from `dev` into `main`. Edit `CHANGELOG.md` in the PR if
   an entry needs rewording.
3. Merge it with a merge commit. On `main`, CI runs every job, then the `release` job tags
   `vX.Y.Z` and publishes a GitHub Release with the version's changelog section and the builds:
   the Brave scriptlet and the Chromium and Firefox extension zips.
4. Optionally, attach the Safari app: run the Safari app workflow with `release` set to
   `vX.Y.Z` (see CI).
