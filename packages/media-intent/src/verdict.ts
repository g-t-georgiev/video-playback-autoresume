import type { CallOrigin } from "./stack";

/**
 * Who paused (or played), from the most to the least specific evidence:
 * - `media-session`: the page's Media Session handler ran, i.e. the OS media
 *   panel, a keyboard media key or a headset button.
 * - `user-input`: a trusted click, tap or key press on the page just before.
 * - `console` / `extension` / `page-script`: who called `play()`/`pause()`.
 * - `native`: no JS call at all: the browser itself (the media ended, a
 *   media key with no handler registered, audio focus lost, native controls).
 */
export type Verdict = "media-session" | "user-input" | CallOrigin | "native";

export interface Evidence {
  /** Milliseconds since the last Media Session action, if any. */
  mediaSessionAgoMs: number | null;
  /** Milliseconds since the last trusted pointer or key input, if any. */
  inputAgoMs: number | null;
  /** Origin of the `play()`/`pause()` call that caused the event, or `null` without one. */
  callOrigin: CallOrigin | null;
}

/** Evidence older than this doesn't count. */
export const DEFAULT_WINDOW_MS = 1000;

const recent = (agoMs: number | null, windowMs: number): boolean =>
  agoMs !== null && agoMs >= 0 && agoMs <= windowMs;

export function judge(evidence: Evidence, windowMs = DEFAULT_WINDOW_MS): Verdict {
  if (recent(evidence.mediaSessionAgoMs, windowMs)) return "media-session";
  if (recent(evidence.inputAgoMs, windowMs)) return "user-input";
  return evidence.callOrigin ?? "native";
}

/** Whether a verdict means a person asked for it, by input, media keys or the console. */
export function isUserIntent(verdict: Verdict): boolean {
  return verdict === "media-session" || verdict === "user-input" || verdict === "console";
}
