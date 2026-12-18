# Firefox Add-ons (AMO) listing

Text for the listing form on [addons.mozilla.org](https://addons.mozilla.org/developers/). The
listing is live at <https://addons.mozilla.org/addon/video-playback-autoresume/>.
Paste each block as is. The images are under [Screenshots](#screenshots), the other answers under
[Form answers](#form-answers).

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

- **Categories (Firefox):** Photos, Music & Videos.
- **License:** MIT License.
- **Privacy policy:** not needed. The extension collects no data, and its manifest declares
  `data_collection_permissions: { required: ["none"] }`.
- **Homepage and support site:** <https://github.com/g-t-georgiev/video-playback-autoresume> and
  its [Issues page](https://github.com/g-t-georgiev/video-playback-autoresume/issues).
- **Source code (reviewer upload):** needed, because the add-on is bundled by Vite. Upload the
  repository at the release tag, made with
  `git archive --format=zip -o video-playback-autoresume-vX.Y.Z-source.zip vX.Y.Z`. It contains
  only tracked files, so no `node_modules` or `dist`.
- **Notes to reviewer:** paste this. The repository holds other packages too, so the build
  command is scoped to the extension; the root has no `build:extension` script.

  ```text
  Requires Bun 1.4 or later. From the repository root, run:

    bun install --frozen-lockfile
    bun run --cwd apps/autoresume build:extension

  The add-on is apps/autoresume/dist/extension/firefox.zip. It is built with Vite from the TypeScript in apps/autoresume/src, without minification. media-session.js runs in the page's main world at document_start to see YouTube's Media Session handlers: headset and media-key pauses reach the page only through them, and the extension must not undo the user's own pause.
  ```
