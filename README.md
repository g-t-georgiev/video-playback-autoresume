<p align="center"><img src="assets/brand/icon.svg" width="96" alt="" /></p>

# Video Playback Autoresume

Automatically dismisses YouTube's _"Video paused. Continue watching?"_ prompt and resumes playback.
It works whatever language YouTube is in.

- A small draggable pane in the bottom-right corner shows when playback was last resumed and lets
  you toggle the behaviour on and off. Click its icon to collapse it to a small orb (and again to
  expand it); the `⋯` menu holds the options below.
- A notification appears each time playback is resumed, with a **Turn off** action
  (_Notify on resume_).
- An on/off button sits in the player's control bar, so it is also reachable in fullscreen
  (_Button in player_).

In the background (another tab, a minimized window, or another window focused) it only resumes a
pause when the prompt shows up, since it can't tell who paused otherwise: a pause by media keys or
the OS media controls stays paused. If the browser refuses to play in the background, it resumes
as soon as you return to the tab.

Settings (on/off, collapsed, options and the pane's position) are saved and shared by all YouTube
tabs: in extension storage for the extension, in the site's `localStorage` for the scriptlet (or in
memory if neither is available).

Ships in two forms:

| Distribution            | Output                                    | Browsers                              |
| ----------------------- | ----------------------------------------- | ------------------------------------- |
| Brave custom scriptlet  | `dist/scriptlet/user-video-autoresume.js` | Brave                                 |
| Browser extension (MV3) | `dist/extension/chromium/`                | Chrome, Edge, Brave, Opera (Chromium) |
|                         | `dist/extension/firefox/`                 | Firefox (Gecko)                       |
|                         | `dist/extension/safari/`                  | Safari (WebKit)                       |

## Development

Requires [Bun](https://bun.sh). The toolchain is [Vite+](https://viteplus.dev) (`vp`), installed as a
dev dependency.

```bash
bun install
bun run dev              # demo page at /demo/ (BROWSER=none to not open a browser)
bun run demo             # build the scriptlet into dist/, then serve and open /demo/
bun run demo:watch       # rebuild dist/scriptlet/ on change and serve /demo/ with that file
bun run build            # both distributions
bun run build:scriptlet  # Brave scriptlet only
bun run build:extension  # browser extensions only
bun run check            # format + lint + type check
bun run fix              # auto-fix formatting and lint
bun run test             # unit tests (Vitest + happy-dom)
bun run test:watch       # unit tests in watch mode
bun run test:e2e         # builds the extension, then runs Playwright e2e tests
bun run test:all         # unit + e2e
```

Code style lives in the `fmt` and `lint` blocks of `vite.config.ts` (plus `.editorconfig`), so it
applies to every editor and to `bun run check`. Strings use double quotes, enforced by the formatter
and the custom `project/double-quotes` lint rule in `lint/plugin.ts`. The same conventions are
spelled out for AI agents in `.claude/rules/` and `.agent/rules/`. For VS Code, install the recommended Vite+ extension pack and
enable format on save in your user settings.

Line endings are always LF (enforced by `.gitattributes`), regardless of `core.autocrlf`.

### Demo

`bun run dev` opens `/demo/`: a fake YouTube-like player (a generated canvas video stream) with
the widget injected exactly like the Brave scriptlet, as a classic IIFE script served from
`/user-video-autoresume.js` and rebuilt whenever `src/` changes.

| Command              | Scriptlet the demo loads                                 | `dist/scriptlet/`       |
| -------------------- | -------------------------------------------------------- | ----------------------- |
| `bun run dev`        | Bundled in memory, rebuilt on change                     | Not written             |
| `bun run demo`       | Bundled in memory, rebuilt on change                     | Built once, at start-up |
| `bun run demo:watch` | The `dist/` file, rebuilt by a watcher; the page reloads | Rebuilt on every change |

`demo:watch` runs `vp build --mode scriptlet --watch` and `vp dev` side by side and stops both on
Ctrl+C, so the demo runs exactly the file you paste into Brave. Extra arguments go to `vp dev`
(e.g. `bun run demo:watch --port 5199`).

- **Force a case**: show the "Continue watching?" prompt, pause externally (no prompt), simulate
  a user pause, swap the `<video>` element (like YouTube navigation), or play.
- **Timers**: run any case after N seconds, once or repeating, with a live countdown.
- **Background tab**: emulate a hidden, unfocused tab (optionally refusing `play()`, like a strict
  autoplay policy) for the scriptlet. Or start a timer and really switch tabs, minimize the window
  or focus another one; the log records visibility and focus changes. The extension runs in an
  isolated world and only sees real switches.
- **User pauses**: click the video or ▶/❚❚, or press <kbd>Space</kbd> on the focused player. The
  widget should leave these alone.
- **State and event log**: counters for pauses, prompts, auto-resumes and widget confirmations,
  plus a timestamped log of every play/pause and who caused it.

### Tests

- **Unit** (`src/**/*.test.ts`, `build/**/*.test.ts`): components, DOM helpers, `AutoResumer`
  with a fake `<video>` and fake timers, app wiring and manifest generation.
- **E2E** (`e2e/`, Playwright):
  - `scriptlet` project: drives the demo page with the IIFE bundle through every case above.
  - `scriptlet-scrollbars` project: the drag tests in Chromium with classic scrollbars shown,
    which headless browsers otherwise hide.
  - `scriptlet-webkit` project: the same suite in WebKit, the Safari engine. It runs on Windows
    and Linux too, so Safari behaviour can be tested without a Mac.
  - `extension` project: loads `dist/extension/chromium` as an unpacked extension and serves the
    demo under `https://www.youtube.com/` to check that the content script is injected and works,
    and that it isn't injected on other sites.

First run: `bunx playwright install chromium webkit`.

### Project layout

```
src/
  components/   UI in shadow roots: StatusPane (grip, icon button, StatusText, ToggleSwitch,
                SettingsMenu), Toast, PlayerButton
  storage/      Key-value stores (extension storage.local, localStorage, memory) and createStore()
  core/         AutoResumer: watches the <video> element and resumes playback
  utils/        DOM and time helpers
  entries/      Build entries: scriptlet.ts and content-script.ts
  test/         Unit test helpers (fake <video>, player DOM)
  settings.ts   Typed, validated settings (enabled, position) on top of a store
  app.ts        Wires the UI to the AutoResumer and the saved settings
  bootstrap.ts  Host guard + start after page load
build/          Build targets, extension manifests, Vite plugins (extension packages, dev IIFE)
demo/           Demo page: fake player, case controls, timers, event log
assets/brand/   Icon SVG masters and palette (PNGs are rendered at build time)
lint/           Custom Oxlint rules (project/double-quotes)
e2e/            Playwright tests for the scriptlet (demo) and the Chromium extension
```

## Installing

### Brave scriptlet

1. Open `brave://settings/shields/filters` and enable **Developer mode**.
2. Under **Custom scriptlets**, add a new scriptlet named `user-video-autoresume.js` and paste the
   contents of `dist/scriptlet/user-video-autoresume.js`.
3. Add this rule to **Create custom filters**:
   ```
   youtube.com##+js(user-video-autoresume.js)
   ```

### Chrome / Edge / Brave / Opera

Open the extensions page (`chrome://extensions`, `edge://extensions`, `brave://extensions` or
`opera://extensions`), enable **Developer mode**, click **Load unpacked** and pick
`dist/extension/chromium`.

### Firefox

Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick
`dist/extension/firefox/manifest.json`. For a permanent install the package must be signed through
[addons.mozilla.org](https://addons.mozilla.org/developers/).

### Safari

Safari extensions only run inside a native macOS app built with Xcode, so this step needs a Mac;
Safari itself has no Windows version. From Windows you can still:

- test the widget in **WebKit**, Safari's engine: `bun run test:e2e` includes a WebKit project;
- get a **ready-built app** from CI: the `safari` job (macOS runner) runs
  `bun run package:safari` and uploads `video-playback-autoresume-safari.zip` as an artifact.

On a Mac, either unzip that artifact or build it yourself with `bun run package:safari`
(`dist/safari/Video Playback Autoresume.app`). Then open the app once, enable Safari >
Settings > Developer > **Allow unsigned extensions**, and switch the extension on under
Settings > Extensions. The app is ad-hoc signed for local use; publishing to the App Store
requires an Apple Developer account.

## CI

`.github/workflows/ci.yml` runs on pull requests and pushes to `dev` and `main`:

| Job       | Runner | Does                                                                            |
| --------- | ------ | ------------------------------------------------------------------------------- |
| `changes` | Ubuntu | Decides whether the `safari` job needs to run                                   |
| `checks`  | Ubuntu | `check`, unit tests, both builds; uploads `dist/` as an artifact                |
| `e2e`     | Ubuntu | Playwright: Chromium + WebKit demo suites and extension tests (browsers cached) |
| `safari`  | macOS  | Packages the Safari app and uploads it as an artifact                           |

macOS runners queue longer and cost more, so `safari` only runs for pushes to `main`, PRs into
`main` (releases), manual runs, and other PRs and pushes that touch what it packages:
`scripts/package-safari.sh`, the manifest, icon and extension build files, `assets/brand/`,
`package.json`, `bun.lock` or `ci.yml`. To build the app for any other branch, run the workflow
manually (**Actions › CI › Run workflow**).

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
