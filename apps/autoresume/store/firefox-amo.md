# Firefox Add-ons (AMO) listing

Text for the listing form on [addons.mozilla.org](https://addons.mozilla.org/developers/).
Paste each block as is. The other answers are under [Form answers](#form-answers).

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

## Form answers

- **Categories (Firefox):** Photos, Music & Videos.
- **License:** MIT License.
- **Privacy policy:** not needed. The extension collects no data, and its manifest declares
  `data_collection_permissions: { required: ["none"] }`.
- **Support site:** the repository's Issues page, once the repository is public.
- **Source code (reviewer upload):** needed, because the add-on is bundled by Vite. Upload a zip
  of the repository at the release tag. Build it with `bun install --frozen-lockfile`, then
  `bun run build:extension` in `apps/autoresume/`. The output is
  `apps/autoresume/dist/extension/firefox.zip`.
- **Notes to reviewer:** "The bundle is built with Vite from TypeScript in `apps/autoresume/src`,
  without minification. `media-session.js` runs in the page's main world at `document_start`, to
  see YouTube's Media Session handlers. Headset and media-key pauses reach the page only through
  them, and the extension must not undo the user's own pause."
