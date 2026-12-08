import { MediaIntentTracker } from "@vpa/media-intent";
import { MEDIA_SESSION_ACTION_EVENT } from "../config";

/**
 * Relays the page's Media Session actions (headset buttons, media keys, the OS
 * media panel) as a `MEDIA_SESSION_ACTION_EVENT` on `window`. Events reach an
 * extension's isolated world too, where the auto-resumer may run.
 *
 * It wraps the handlers the page registers, so it must run in the page's own
 * JS world before the page registers them (document start). Returns the
 * tracker doing it, or `null` if the browser has no Media Session API.
 */
export function relayMediaSessionActions(): MediaIntentTracker | null {
  if (typeof window.MediaSession !== "function") return null;

  const tracker = new MediaIntentTracker().install();

  tracker.onSignal((signal) => {
    if (signal.kind !== "action") return;
    // A string, not an object: Firefox hides the page's objects from content scripts.
    window.dispatchEvent(new CustomEvent(MEDIA_SESSION_ACTION_EVENT, { detail: signal.action }));
  });

  return tracker;
}
