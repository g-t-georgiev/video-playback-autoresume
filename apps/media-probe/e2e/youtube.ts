import type { BrowserContext, Page } from "@playwright/test";
import type { MediaEvent } from "../src/events";

export const WATCH_URL = "https://www.youtube.com/watch?v=probe";

const PAGE = `<!doctype html>
<html>
  <head><title>Fake watch page</title></head>
  <body>
    <div class="html5-video-player">
      <video id="video" muted></video>
      <button id="pause" class="ytp-play-button">Pause</button>
    </div>
    <script src="/s/player/base.js"></script>
  </body>
</html>`;

/** Stands in for YouTube's player script: it has a URL, like base.js. */
const PLAYER_JS = `
const video = document.getElementById("video");
// A silent live stream: a real media element that plays and pauses, with no
// network. (Where there's no WebAudio, the tests mock playback instead.)
const AudioContext = window.AudioContext || window.webkitAudioContext;
if (AudioContext) video.srcObject = new AudioContext().createMediaStreamDestination().stream;
if (navigator.mediaSession) {
  navigator.mediaSession.setActionHandler("pause", function ytPauseHandler() { video.pause(); });
  navigator.mediaSession.setActionHandler("play", function ytPlayHandler() { video.play(); });
}
document.getElementById("pause").addEventListener("click", function onPauseClick() { video.pause(); });
// The page pausing on its own (like the idle prompt), triggered from a test.
window.addEventListener("message", function onMessage(event) {
  if (event.data === "pause-later") setTimeout(function idlePause() { video.pause(); }, 1500);
});
`;

/** Serves the fake watch page under youtube.com, so the extension's match patterns apply. */
export async function serveYouTube(context: BrowserContext): Promise<void> {
  await context.route("https://www.youtube.com/**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/s/player/base.js") {
      return route.fulfill({ contentType: "text/javascript", body: PLAYER_JS });
    }
    return route.fulfill({ contentType: "text/html", body: PAGE });
  });
}

/**
 * Init script, to run before the probe. Mocks the Media Session API where the
 * browser build has none (Playwright's WebKit on Windows; Safari has it), and
 * in every engine remembers the handlers the page registers, so a test can
 * call one like the browser does on a media key: `window.__mediaSessionAction("pause")`.
 */
export function mediaSessionShim(): void {
  type Handler = ((details: { action: string }) => void) | null;
  const scope = window as unknown as {
    MediaSession?: {
      prototype: { setActionHandler: (this: unknown, action: string, handler: Handler) => void };
    };
    __mediaSessionAction?: (action: string) => void;
  };

  if (!("mediaSession" in navigator)) {
    class MediaSession {
      playbackState = "none";
      metadata = null;
      setActionHandler(_action: string, _handler: Handler): void {}
      setPositionState(): void {}
    }
    scope.MediaSession = MediaSession;
    Object.defineProperty(navigator, "mediaSession", { value: new MediaSession() });
  }

  const handlers = new Map<string, Handler>();
  const proto = scope.MediaSession!.prototype;
  const setActionHandler = proto.setActionHandler;
  proto.setActionHandler = function (this: unknown, action: string, handler: Handler) {
    handlers.set(action, handler);
    return setActionHandler.call(this, action, handler);
  };
  scope.__mediaSessionAction = (action) => handlers.get(action)?.({ action });
}

/**
 * Init script, to run before the probe, for Playwright's WebKit, which can't
 * play media in these tests: `play()` never settles, on Windows (no WebAudio
 * either) or on Linux CI. `play()`/`pause()` flip `paused` and fire the events
 * like a real element; the probe wraps these methods and listens to the events
 * as usual.
 */
export function mediaPlaybackShim(): void {
  const proto = HTMLMediaElement.prototype;
  const paused = new WeakMap<HTMLMediaElement, boolean>();
  const set = (media: HTMLMediaElement, value: boolean, type: string) => {
    if ((paused.get(media) ?? true) === value) return;
    paused.set(media, value);
    media.dispatchEvent(new Event(type));
  };
  Object.defineProperty(proto, "paused", {
    configurable: true,
    get(this: HTMLMediaElement) {
      return paused.get(this) ?? true;
    },
  });
  proto.play = function play(this: HTMLMediaElement) {
    set(this, false, "play");
    return Promise.resolve();
  };
  proto.pause = function pause(this: HTMLMediaElement) {
    set(this, true, "pause");
  };
}

/** Starts playback and waits until it's playing. */
export async function playVideo(page: Page): Promise<void> {
  await page.evaluate(() => (document.getElementById("video") as HTMLVideoElement).play());
  await page.waitForFunction(() => !(document.getElementById("video") as HTMLVideoElement).paused);
}

/** The last recorded pause. */
export function lastPause(page: Page): Promise<MediaEvent | undefined> {
  return page.evaluate(
    () =>
      (window.mediaProbe?.events() ?? [])
        .filter((e) => e.kind === "media" && e.type === "pause")
        .at(-1) as MediaEvent | undefined,
  );
}

/** Starts a recording, as the panel's Start does: the probe keeps nothing until then. */
export async function startRecording(page: Page, tags = ["e2e"]): Promise<void> {
  await page.evaluate((tags) => window.mediaProbe!.start(tags), tags);
}
