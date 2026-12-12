# Media Intent Probe

A research tool, released on its own (`media-probe-vX.Y.Z` tags, see [`CHANGELOG.md`](CHANGELOG.md)). It records **who plays and pauses** YouTube videos,
to check on real YouTube whether a user's pause can be told from one YouTube triggers itself, using
[`@vpa/media-intent`](../../packages/media-intent/):

- **Media Session**: the page's handlers for the OS media panel, keyboard media keys and headset
  buttons, wrapped so each action is seen.
- **Trusted input** (clicks, taps, key presses) and **User Activation**
  (`navigator.userActivation`). Keys typed into fields aren't recorded.
- **Call stacks** of every `play()`/`pause()`: YouTube's code, the console or an extension.

Each play/pause gets a verdict, the first that applies: `media-session` → `user-input` → the caller
(`console`, `extension`, `page-script`, `unknown`) → `native` (no JS call: the browser itself).
Evidence counts for 1 s. User Activation is recorded next to the verdict, to compare the two.

## Build and install

```sh
bun run build           # dist/userscript/media-probe.user.js, dist/extension/{chromium,firefox,safari}/, {chromium,firefox}.zip
bun run package:safari  # macOS with Xcode: dist/safari/Media Intent Probe.app
```

It must run **in the page's JS world, before YouTube's scripts**, or it can't wrap the Media
Session handlers YouTube registers while loading (media keys would then look `native`).

- **Extension** (Chrome, Edge, Brave, Opera; Firefox 128+): load `dist/extension/chromium`
  unpacked (`chrome://extensions` › Developer mode › Load unpacked), or in Firefox
  `about:debugging` › This Firefox › Load Temporary Add-on › `dist/extension/firefox.zip` (until
  Firefox restarts; Developer Edition and Nightly can install it for good, unsigned, with
  `xpinstall.signatures.required` set to `false`).
  Its content script runs in the page's world (`"world": "MAIN"`) at `document_start`.
- **Safari 18+** (macOS): run `bun run package:safari` on a Mac, or run the Safari app workflow by
  hand with `app` set to `media-probe`, or with `release` set to a `media-probe-v…` tag to attach
  the app to that release. Open the app once, enable Safari › Settings › Developer › "Allow unsigned
  extensions", turn the probe on in Settings › Extensions, and allow it on `youtube.com` (Safari
  asks per site). Safari 18 is the first with `"world": "MAIN"` content scripts. Older versions
  could only inject a `<script>` tag, which runs after YouTube's first scripts and needs YouTube's
  CSP to allow it.
- **Userscript** (Tampermonkey, Violentmonkey): create a script from
  `dist/userscript/media-probe.user.js`. Its header sets `@run-at document-start`, `@grant none`
  and `@inject-into page`.
- **Brave scriptlet**: add the userscript as a custom scriptlet (e.g. `user-media-probe.js`) with
  `youtube.com##+js(user-media-probe.js)`.

Only one probe runs per page if several are installed. Events are kept in the site's
`localStorage` (up to 5000, in chunks of 250), so they survive reloads, and go if you clear
YouTube's site data.

The probe **records only between Start and Stop**. Its hooks are installed from the page's start
all the same, so a recording started later still sees the Media Session handlers YouTube registered
while loading, but until then they do as little as they can: nothing is kept, and `play()`/`pause()`
stacks aren't captured. A running recording, and its tags, go on after a reload.

## Use

**Panel** (every build: extension, userscript, Brave scriptlet): click **Media probe** at the bottom
left of a YouTube page. It shows, live:

- **Now**: whether the page is shown and focused, the video playing or paused, the "Continue
  watching?" prompt, and which Media Session handlers YouTube registered (media keys need `pause`).
- **Recording**: select one or more tags for what you're about to test (presets such as media key,
  OS media panel, headset button…, or type your own and **Add** it), then **Start**. Every event is
  labeled with the selected tags. During a recording, the tags it started with are grayed out and
  stay until you **Stop**; you can still add others, and toggle those off again.
- **Auto stop** (next to Start/Stop, off by default): stop the recording after 5, 15 or 60 minutes
  without play/pause, input or media keys. Leave it off for the prompt scenario, which takes hours.
- **Latest play/pause** and **Summary**: the verdicts as they come in.
- **Export JSON** saves everything, stacks included; **Delete all** deletes it.

The summary and the report group events **per tag**: an event with several tags counts once in
each of them, so the summary's totals can add up to more than the number of events. For preset
tags, the summary also shows the **expected** verdict (from the table below) and how many events got
it (**as expected**); each row of a tag's report group says whether it did.

Clicks and typing on the panel aren't recorded as input and don't reach YouTube's shortcuts, so
they don't skew the verdicts. <kbd>Esc</kbd> or **–** collapses it; it remembers being open. Its
launcher's dot is red while recording.

**Popup** (extension): click the toolbar icon on a YouTube tab: the same tags, Start/Stop, summary and
latest events, updated on **Refresh**.

**Console** (every build):

```js
mediaProbe.start(["media key", "background"]); // record, with tags for what you're about to do
mediaProbe.setTags(["media key", "background", "bluetooth"]); // add tags; the starting ones stay
mediaProbe.stop(); // stop recording; what's recorded stays
mediaProbe.setAutoStop(15); // stop after 15 min without activity; null: never (the default)
mediaProbe.mark("media key"); // shortcut: start with one tag; mark() stops
mediaProbe.report(); // tables of play/pause events with their verdicts, per tag
mediaProbe.summary(); // verdict counts per tag, and how often activation was active
mediaProbe.download(); // all events as JSON
mediaProbe.clear();
```

## Scenarios to record

Record each one with its tag, repeat it a few times, in the foreground and in the background (another tab,
minimized window, another window focused), then compare the summary with the expectation: for
these presets, its **as expected** column counts the matches.

| Scenario                                                          | Expected verdict                 |
| ----------------------------------------------------------------- | -------------------------------- |
| Click the video / the ▶❚❚ button                                  | `user-input`                     |
| <kbd>Space</kbd> / <kbd>K</kbd> on the player                     | `user-input`                     |
| Keyboard media key (▶❚❚)                                          | `media-session`                  |
| OS media panel (Windows flyout, macOS Now Playing)                | `media-session`                  |
| Headset / Bluetooth button                                        | `media-session`                  |
| Unplug headphones / disconnect Bluetooth                          | ? (`native` or `page-script`)    |
| `document.querySelector("video").pause()` in console              | `console`                        |
| `document.getElementById("movie_player").pauseVideo()` in console | `console`                        |
| "Continue watching?" prompt                                       | `page-script`, `prompt: true`    |
| Ads starting/ending, video ending, autoplay next                  | `page-script` / `native`         |
| Another tab starting audio                                        | ? (`native` on Android/ChromeOS) |

The prompt only shows after a long time without interaction (typically hours with autoplay on), so
leave a playlist running and check the report later.

## What's verified so far

The e2e tests (`bun run test:e2e`) run the extension in Chromium, and the userscript in Chromium
and in WebKit (Safari's engine). They use a fake watch page served under `www.youtube.com`, whose
own script registers Media Session handlers like YouTube does:

| Case                                    | Result                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------- |
| Nothing kept before Start or after Stop | No events                                                              |
| Reload during a recording               | Goes on: a `resume` event, then events with the same tags              |
| Probe starts before the page's scripts  | Handler registrations seen, attributed to the page script              |
| Click on the player                     | `user-input`, call from page script                                    |
| `pause()` from the console (DevTools)   | `console`                                                              |
| The page pausing on a timer             | `page-script`, no input                                                |
| The page's `pause` handler run          | `media-session`                                                        |
| Popup (extension)                       | Shows the recordings, adds tags, stops and starts a recording          |
| Panel (every build)                     | Live state and recordings, tags, start/stop, export; own input ignored |

The `media-session` case calls the page's handler the way the browser does on a media key.
Playwright's and DevTools' key events reach the page only as a DOM `keydown`: when tried, no action
ran and the video didn't pause. The real OS path is tested in the autoresume app's `os` e2e project
(`apps/autoresume/e2e/os/`, Windows): Windows' media flyout and the system-wide Play/Pause key do
reach the page's handler through the OS and the browser, in the foreground and in the background. Real YouTube
does register them: loaded once in Chromium, its `base.js` set `play`, `pause`, `seekbackward`,
`seekforward`, `seekto`, `nexttrack` and `previoustrack`, and the probe saw all of them.

Playwright's WebKit can't play media in these tests (`play()` never settles, on Windows or on Linux
CI), and on Windows it has no Media Session API, so the tests mock them (`e2e/youtube.ts`). The mocks are installed before the probe starts, as the
browser's own APIs would be.
Earlier checks also showed that `userActivation.isActive` stays true for ~5 s after any input in
Chromium and WebKit, so on its own it can't tell a YouTube pause shortly after a click from the
user's.

## Limits

- Console detection is per engine: Chromium `<anonymous>`, Firefox `debugger eval code`, WebKit
  frames with no location at all (`@`, `global code@`: code without a source URL, as the console
  and Playwright's `evaluate()` run; page scripts always have one). The WebKit rule is covered by
  the e2e tests in Playwright's WebKit; Safari's own console is unverified. Async hops (timers,
  promises) cut stacks.
- The output isn't minified: the call tracer recognizes its own stack frames by their names.
