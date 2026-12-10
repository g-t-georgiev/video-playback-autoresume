import { MediaIntentTracker } from "@vpa/media-intent";
import { createPlayerDom, showConfirmDialog } from "@vpa/youtube/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { isMediaEvent, type ProbeEvent } from "./events";
import { installProbe, type MediaProbe } from "./probe";
import { EventStore, INDEX_KEY } from "./storage";

/** A minimal Media Session, as happy-dom has none: handlers run on `trigger()`. */
class FakeMediaSession {
  playbackState: MediaSessionPlaybackState = "none";
  readonly handlers = new Map<string, MediaSessionActionHandler | null>();
  setActionHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
    this.handlers.set(action, handler);
  }
  trigger(action: MediaSessionAction) {
    this.handlers.get(action)?.({ action });
  }
}

describe("installProbe", () => {
  let tracker: MediaIntentTracker;
  let probe: MediaProbe;
  let session: FakeMediaSession;

  beforeAll(() => {
    vi.stubGlobal("MediaSession", FakeMediaSession);
    session = new FakeMediaSession();
    Object.defineProperty(navigator, "mediaSession", { value: session, configurable: true });
    tracker = new MediaIntentTracker().install();
    probe = installProbe(tracker);
  });

  afterAll(() => {
    tracker.uninstall();
    delete window.mediaProbe;
  });

  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    probe.clear();
    probe.mark();
    document.body.replaceChildren();
  });

  const lastMedia = () => probe.events().filter(isMediaEvent).at(-1);

  it("installs once, on `window.mediaProbe`", () => {
    expect(window.mediaProbe).toBe(probe);
    expect(installProbe(tracker)).toBe(probe);
  });

  it("records pauses with the tracker's verdict and the page's state", () => {
    const { video } = createPlayerDom();
    showConfirmDialog();

    video.pause();

    expect(lastMedia()).toMatchObject({
      kind: "media",
      type: "pause",
      player: true,
      prompt: true,
      verdict: "native",
      userIntent: false,
    });
  });

  it("records media-key pauses through the page's handler", () => {
    const { video } = createPlayerDom();
    navigator.mediaSession.setActionHandler("pause", () => video.pause());

    probe.mark("media key");
    session.trigger("pause");

    const events = probe.events();
    expect(events).toContainEqual(expect.objectContaining({ kind: "handler", action: "pause" }));
    expect(events).toContainEqual(expect.objectContaining({ kind: "action", action: "pause" }));
    expect(lastMedia()).toMatchObject({ scenario: "media key", verdict: "media-session" });
  });

  it("summarizes for the popup", () => {
    const { video } = createPlayerDom();
    // Well past earlier tests' evidence (e.g. the media-key action).
    const later = performance.now() + 60_000;
    vi.spyOn(performance, "now").mockReturnValue(later);
    probe.mark("timer");
    video.pause();

    const snapshot = probe.snapshot();

    expect(snapshot).toMatchObject({ scenario: "timer", lateInstall: true });
    expect(snapshot.summary).toEqual([
      { scenario: "timer", event: "pause", total: 1, "activation active": 0, native: 1 },
    ]);
    expect(snapshot.recent).toHaveLength(1);
  });

  it("stores events, and exports them all", () => {
    probe.mark("persisted");
    const exported = JSON.parse(probe.exportJson()) as ProbeEvent[];

    const stored = new EventStore<ProbeEvent>(localStorage).events;
    expect(stored.at(-1)).toMatchObject({ kind: "scenario", scenario: "persisted" });
    expect(exported).toEqual(stored);
  });

  it("clears stored events", () => {
    probe.mark("gone");
    probe.exportJson();

    probe.clear();

    expect(probe.events()).toEqual([]);
    expect(localStorage.getItem(INDEX_KEY)).toBeNull();
  });
});
