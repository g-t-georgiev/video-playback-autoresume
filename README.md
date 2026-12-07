# Video Playback Autoresume

Automatically dismisses YouTube's _"Video paused. Continue watching?"_ prompt and resumes playback.
A small draggable pane in the bottom-right corner shows when playback was last resumed and lets you
toggle the behaviour on and off.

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
bun run dev              # demo page at /demo/
bun run build            # both distributions
bun run build:scriptlet  # Brave scriptlet only
bun run build:extension  # browser extensions only
bun run check            # format + lint + type check
bun run fix              # auto-fix formatting and lint
bun run test             # unit tests
```

### Project layout

```
src/
  components/   UI components (StatusPane = DragHandle + StatusText + ToggleSwitch)
  core/         AutoResumer: watches the <video> element and resumes playback
  utils/        DOM and time helpers
  entries/      Build entries: scriptlet.ts and content-script.ts
  app.ts        Wires the UI to the AutoResumer
  bootstrap.ts  Host guard + start after page load
build/          Extension manifest generator and Vite plugin
demo/           Local demo page for `bun run dev`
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

Safari extensions must be wrapped in a native app. On macOS with Xcode installed:

```bash
xcrun safari-web-extension-converter dist/extension/safari
```

Then build and run the generated Xcode project and enable the extension in Safari's settings.

## Branching

- `main` is the release branch. It only receives changes through pull requests from `dev`.
- `dev` is the integration branch.
- Feature branches are created from `dev` following
  [Conventional Branch](https://conventional-branch.github.io/) naming (`feat/…`, `fix/…`,
  `chore/…`) and merged back into `dev`.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/).
