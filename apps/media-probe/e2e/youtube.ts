import type { BrowserContext, Page } from "@playwright/test";

export const WATCH_URL = "https://www.youtube.com/watch?v=probe";

/** A short silent mono WAV, so the `<video>` really plays and pauses. */
function silentWav(seconds = 2, sampleRate = 8000): Buffer {
  const samples = seconds * sampleRate;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  return wav;
}

const PAGE = `<!doctype html>
<html>
  <head><title>Fake watch page</title></head>
  <body>
    <div class="html5-video-player">
      <video id="video" src="/silent.wav" loop muted></video>
      <button id="pause" class="ytp-play-button">Pause</button>
    </div>
    <script src="/s/player/base.js"></script>
  </body>
</html>`;

/** Stands in for YouTube's player script: it has a URL, like base.js. */
const PLAYER_JS = `
const video = document.getElementById("video");
navigator.mediaSession.setActionHandler("pause", function ytPauseHandler() { video.pause(); });
navigator.mediaSession.setActionHandler("play", function ytPlayHandler() { video.play(); });
document.getElementById("pause").addEventListener("click", function onPauseClick() { video.pause(); });
// The page pausing on its own (like the idle prompt), triggered from a test.
window.addEventListener("message", function onMessage(event) {
  if (event.data === "pause-later") setTimeout(function idlePause() { video.pause(); }, 1500);
});
`;

/** Serves the fake watch page under youtube.com, so the extension's match patterns apply. */
export async function serveYouTube(context: BrowserContext): Promise<void> {
  const wav = silentWav();
  await context.route("https://www.youtube.com/**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/silent.wav") return route.fulfill({ contentType: "audio/wav", body: wav });
    if (pathname === "/s/player/base.js") {
      return route.fulfill({ contentType: "text/javascript", body: PLAYER_JS });
    }
    return route.fulfill({ contentType: "text/html", body: PAGE });
  });
}

/** Starts playback from page script and waits until it's playing. */
export async function playVideo(page: Page): Promise<void> {
  await page.evaluate(() => (document.getElementById("video") as HTMLVideoElement).play());
  await page.waitForFunction(() => !(document.getElementById("video") as HTMLVideoElement).paused);
}

/** The verdict of the last recorded pause. */
export function lastPause(page: Page) {
  return page.evaluate(() => {
    const pauses = (window.mediaProbe?.events() ?? []).filter(
      (e) => e.kind === "media" && e.type === "pause",
    );
    return pauses.at(-1) as
      | Extract<
          ReturnType<NonNullable<typeof window.mediaProbe>["events"]>[number],
          { kind: "media" }
        >
      | undefined;
  });
}
