import type { ServerResponse } from "node:http";
import type { Plugin } from "vite-plus";
import { createSilentWav } from "./silent-wav";

export const DEMO_MEDIA_PATH = "/demo/silent.wav";

/**
 * Long enough that the track never loops during a session: WebKit implements
 * `loop` by pausing at the boundary, which the widget would (correctly) treat as
 * an external pause and skew the demo. 10 minutes of 8 kHz 8-bit mono ≈ 4.8 MB.
 */
const DURATION_SECONDS = 10 * 60;

/**
 * Serves the demo player's silent media track over HTTP during `vp dev`.
 * It must be a real URL: Playwright's WebKit build on Windows refuses to play
 * `blob:` and `data:` media. Byte ranges are supported because WebKit
 * requests media in `206 Partial Content` chunks.
 */
export function demoMediaServer(): Plugin {
  let wav: Uint8Array | null = null;

  return {
    name: "demo-media-server",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(DEMO_MEDIA_PATH, (req, res) => {
        wav ??= createSilentWav(DURATION_SECONDS);
        sendWithRanges(wav, req.headers.range, res);
      });
    },
  };
}

export function sendWithRanges(
  body: Uint8Array,
  range: string | undefined,
  res: ServerResponse,
): void {
  const size = body.byteLength;

  res.setHeader("Content-Type", "audio/wav");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "no-store");

  const match = range && /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match) {
    res.setHeader("Content-Length", String(size));
    res.end(body);
    return;
  }

  const [, from = "", to = ""] = match;
  // `bytes=-N` means the last N bytes.
  const start = from === "" ? Math.max(0, size - Number(to)) : Number(from);
  const end = from === "" || to === "" ? size - 1 : Math.min(Number(to), size - 1);

  if (start > end || start >= size) {
    res.statusCode = 416;
    res.setHeader("Content-Range", `bytes */${size}`);
    res.end();
    return;
  }

  res.statusCode = 206;
  res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
  res.setHeader("Content-Length", String(end - start + 1));
  res.end(body.subarray(start, end + 1));
}
