# Firefox Add-ons (AMO) listing

The listing at <https://addons.mozilla.org/addon/video-playback-autoresume/>. With each release,
[`sync-firefox.ts`](sync-firefox.ts) sets it from this repository, so edit it here, not on the
site:

- From the text blocks below: name, summary, description and notes to reviewer. A
  `## Privacy policy` section with a text block would set the privacy policy too; the add-on
  collects no data, so it has none.
- From [`firefox-amo.json`](firefox-amo.json): categories, tags, homepage, contributions URL
  (GitHub Sponsors), license, and the
  experimental and payment flags.
- From the manifest: the minimum Firefox and Firefox for Android versions.
- From the root `CHANGELOG.md`: the version's release notes.

The API can't set the support site, so it and the screenshots are set by hand. How releases get
there: [`README.md`](README.md).

## Name

```text
Video Playback Autoresume
```

## Summary

AMO allows up to 250 characters; this summary is 207.

```text
Clicks "Yes" on YouTube's "Video paused. Continue watching?" prompt for you and resumes playback, in any language. Pauses you make yourself, with clicks, keys, headset buttons or media controls, stay paused.
```

## Description

```text
Listening to a long mix, a podcast or a lecture on YouTube, and the music stops: "Video paused. Continue watching?" Video Playback Autoresume answers that prompt for you, so playback carries on without you going back to the tab.

What it does
• Confirms the "Continue watching?" prompt and resumes playback within about half a second.
• Works whatever language YouTube is in. It finds the prompt by its structure, not its text.
• Also resumes the video when something other than you pauses it.

Your own pauses stay paused
Pausing by clicking the player, pressing Space, using media keys, headset buttons or your system's media controls is left alone. In the background (another tab, a minimized window, or another window in front), it only resumes when the prompt appears, so a pause from your headset or keyboard is never undone.

Controls
• A small pane in the corner shows when playback was last resumed, with an on/off switch. Drag it anywhere, or click its icon to collapse it to a small dot.
• An on/off button in YouTube's player controls, so you can reach it in fullscreen.
• The toolbar button shows how many times playback was resumed in each tab. Click it to turn auto-resume on or off. Pin it from the Extensions menu to keep it in sight.
• An optional notification each time playback resumes, with a "Turn off" button.
• The ⋯ menu turns the notification and the player button on or off.

Settings, including on/off and the pane's position, are remembered and shared across all your YouTube tabs.

Privacy
• Runs only on youtube.com.
• Collects no data and makes no network requests.
• Its only permission is "storage", to remember your settings in the browser. Firefox shows no warning for it when you install.

Open source under the MIT License.
```

## Screenshots

Upload these from [`screenshots/`](screenshots/), in this order, with these captions. They are
1280 × 800, the size AMO recommends. To redo them after a UI change, run `bun run store:screenshots`
in `apps/autoresume/`: it renders them from the demo page.

| File                    | Caption                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| `1-resumed.png`         | Playback resumed on its own, with a notification you can turn off. |
| `2-options.png`         | The pane: on/off switch, time of the last resume, and options.     |
| `3-collapsed-light.png` | Collapsed to a small icon, out of the way. Drag it anywhere.       |

## Form answers

For anything set by hand, or a version submitted by hand.

- **File:** `apps/autoresume/dist/extension/firefox.zip`, made with
  `bun run --cwd apps/autoresume build:extension` at the release tag.
- **Compatibility, categories, tags, license, homepage:** set by `sync-firefox.ts` with each
  release.
- **Privacy policy:** not needed. The extension collects no data, and its manifest declares
  `data_collection_permissions: { required: ["none"] }`.
- **Support site** (by hand): the
  [Issues page](https://github.com/g-t-georgiev/video-playback-autoresume/issues).
- **Source code (reviewer upload):** needed, because the add-on is bundled by Vite. The release
  workflow uploads the repository at the release tag, made with
  `git archive --format=zip -o video-playback-autoresume-vX.Y.Z-source.zip vX.Y.Z`. It contains
  only tracked files, so no `node_modules` or `dist`.

## Notes to reviewer

The repository holds other packages too, so the build command is scoped to the extension; the
root has no `build:extension` script.

```text
Requires Bun 1.4 or later. From the repository root, run:

  bun install --frozen-lockfile
  bun run --cwd apps/autoresume build:extension

The add-on is apps/autoresume/dist/extension/firefox.zip. It is built with Vite from the TypeScript in apps/autoresume/src, without minification. background.js (src/entries/background.ts) only sets the toolbar button's badge from the content script's messages, and turns the saved on/off setting over when the button is clicked. media-session.js runs in the page's main world at document_start to see YouTube's Media Session handlers: headset and media-key pauses reach the page only through them, and the extension must not undo the user's own pause.
```
