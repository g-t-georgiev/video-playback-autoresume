import { createPlayerDom } from "@vpa/youtube/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { MediaIntentTracker } from "@vpa/media-intent";
import { MEDIA_SESSION_ACTION_EVENT, Timings } from "../config";
import { AutoResumer } from "./AutoResumer";
import { relayMediaSessionActions } from "./media-session";

/** A minimal Media Session, as happy-dom has none: handlers run on `trigger()`, like a headset button. */
class FakeMediaSession {
  readonly handlers = new Map<string, MediaSessionActionHandler | null>();
  setActionHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
    this.handlers.set(action, handler);
  }
  trigger(action: MediaSessionAction) {
    this.handlers.get(action)?.({ action });
  }
}

describe("relayMediaSessionActions", () => {
  let session: FakeMediaSession;
  let relay: MediaIntentTracker | null = null;

  beforeEach(() => {
    vi.stubGlobal("MediaSession", FakeMediaSession);
    session = new FakeMediaSession();
    Object.defineProperty(navigator, "mediaSession", { value: session, configurable: true });
  });

  afterEach(() => {
    relay?.uninstall();
    relay = null;
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it("relays the page's Media Session actions as window events", () => {
    relay = relayMediaSessionActions();
    const handler = vi.fn();
    navigator.mediaSession.setActionHandler("pause", handler);
    const actions: unknown[] = [];
    const listener = (event: Event) => actions.push((event as CustomEvent).detail);
    window.addEventListener(MEDIA_SESSION_ACTION_EVENT, listener);

    session.trigger("pause");
    window.removeEventListener(MEDIA_SESSION_ACTION_EVENT, listener);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(actions).toEqual(["pause"]);
  });

  it("does nothing without the Media Session API", () => {
    vi.stubGlobal("MediaSession", undefined);

    expect(relayMediaSessionActions()).toBeNull();
  });

  describe("with the auto-resumer", () => {
    let resumer: AutoResumer;

    beforeEach(() => {
      vi.useFakeTimers();
      resumer = new AutoResumer();
    });

    afterEach(() => {
      resumer.stop();
      vi.useRealTimers();
    });

    it("leaves a headset button pause alone in a focused window", async () => {
      relay = relayMediaSessionActions();
      const { video } = createPlayerDom();
      // Like YouTube: the handler pauses, and the browser sends no keydown.
      navigator.mediaSession.setActionHandler("pause", () => video.pause());
      await resumer.start();

      session.trigger("pause");
      await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

      expect(video.paused).toBe(true);
      expect(video.play).not.toHaveBeenCalled();
    });

    it("leaves it alone when the handler's pause() blocks for longer than the input window", async () => {
      const now = vi.spyOn(performance, "now").mockReturnValue(1_000);
      relay = relayMediaSessionActions();
      const { video } = createPlayerDom();
      // Like WebKit with GStreamer on a busy machine: pause() holds the main
      // thread, and the `pause` event is a task that runs once the handler is done.
      navigator.mediaSession.setActionHandler("pause", () => {
        now.mockReturnValue(1_000 + Timings.userInputWindowMs + 150);
        setTimeout(() => video.pause());
      });
      await resumer.start();

      session.trigger("pause");
      await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

      expect(video.paused).toBe(true);
      expect(video.play).not.toHaveBeenCalled();
    });

    it("still resumes a pause well after an action", async () => {
      const now = vi.spyOn(performance, "now").mockReturnValue(1_000);
      relay = relayMediaSessionActions();
      const { video } = createPlayerDom();
      navigator.mediaSession.setActionHandler("seekforward", () => {});
      await resumer.start();

      session.trigger("seekforward");
      now.mockReturnValue(1_000 + Timings.userInputWindowMs + 1);
      video.pause();
      await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

      expect(video.paused).toBe(false);
    });
  });
});
