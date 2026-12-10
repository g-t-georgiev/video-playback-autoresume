import { MediaIntentTracker } from "@vpa/media-intent";
import { createPlayerDom, showConfirmDialog } from "@vpa/youtube/testing";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { isMediaEvent, type ProbeEvent } from "./events";
import { MemoryStorage } from "./memory-storage";
import { installProbe, STATE_KEY, type MediaProbe } from "./probe";
import { EventStore, INDEX_KEY, LEGACY_KEY } from "./storage";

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
  let storage: MemoryStorage;

  beforeAll(() => {
    vi.stubGlobal("MediaSession", FakeMediaSession);
  });

  /** A fresh probe, as on a page load, over what's in `storage`. */
  const load = (options?: ConstructorParameters<typeof MediaIntentTracker>[0]) => {
    session = new FakeMediaSession();
    Object.defineProperty(navigator, "mediaSession", { value: session, configurable: true });
    tracker = new MediaIntentTracker(options).install();
    probe = installProbe(tracker, storage);
    return probe;
  };

  const unload = () => {
    tracker.uninstall();
    delete window.mediaProbe;
  };

  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    storage = new MemoryStorage();
    load();
  });

  afterEach(() => {
    unload();
    document.body.replaceChildren();
  });

  const lastMedia = () => probe.events().filter(isMediaEvent).at(-1);
  const kinds = () => probe.events().map((e) => (e.kind === "recording" ? e.state : e.kind));

  it("installs once, on `window.mediaProbe`", () => {
    expect(window.mediaProbe).toBe(probe);
    expect(installProbe(tracker, storage)).toBe(probe);
  });

  it("starts off, and keeps nothing until a recording starts", () => {
    const { video } = createPlayerDom();

    video.pause();

    expect(probe.isRecording()).toBe(false);
    expect(probe.events()).toEqual([]);
  });

  it("needs a tag to start", () => {
    expect(() => probe.start([" ", ""])).toThrow(/at least one tag/);
    expect(probe.isRecording()).toBe(false);
  });

  it("records pauses with the tracker's verdict, the page's state and the tags", () => {
    const { video } = createPlayerDom();
    showConfirmDialog();

    probe.start(["Prompt ", "click"]);
    video.pause();

    expect(lastMedia()).toMatchObject({
      kind: "media",
      type: "pause",
      tags: ["prompt", "click"],
      recording: 1,
      player: true,
      prompt: true,
      verdict: "native",
      userIntent: false,
    });
  });

  it("records media-key pauses through the page's handler", () => {
    const { video } = createPlayerDom();
    probe.start(["media key"]);
    navigator.mediaSession.setActionHandler("pause", () => video.pause());

    session.trigger("pause");

    const events = probe.events();
    expect(events).toContainEqual(expect.objectContaining({ kind: "handler", action: "pause" }));
    expect(events).toContainEqual(expect.objectContaining({ kind: "action", action: "pause" }));
    expect(lastMedia()).toMatchObject({ tags: ["media key"], verdict: "media-session" });
  });

  it("lists handlers registered before the start in the start event", () => {
    navigator.mediaSession.setActionHandler("pause", () => {});

    probe.start(["media key"]);

    expect(probe.events()[0]).toMatchObject({
      kind: "recording",
      state: "start",
      handlers: [expect.objectContaining({ action: "pause" })],
    });
    expect(probe.snapshot().handlers).toEqual(["pause"]);
  });

  it("stops keeping events on stop, and keeps what it recorded", () => {
    const { video } = createPlayerDom();
    probe.start(["click"]);
    video.pause();

    probe.stop();
    void video.play();
    video.pause();

    expect(kinds()).toEqual(["start", "media", "stop"]);
    expect(probe.snapshot()).toMatchObject({ recording: false, tags: ["click"], lockedTags: [] });
  });

  it("numbers each recording", () => {
    probe.start(["a"]);
    probe.start(["b"]);

    expect(probe.events().map((e) => [e.recording, e.tags])).toEqual([
      [1, ["a"]],
      [1, ["a"]],
      [2, ["b"]],
    ]);
    expect(kinds()).toEqual(["start", "stop", "start"]);
  });

  it("changes tags during a recording, but keeps the ones it started with", () => {
    const { video } = createPlayerDom();
    probe.start(["click"]);

    probe.setTags(["headset button"]);
    video.pause();

    expect(probe.snapshot()).toMatchObject({
      tags: ["click", "headset button"],
      lockedTags: ["click"],
    });
    expect(kinds()).toEqual(["start", "tags", "media"]);
    expect(lastMedia()?.tags).toEqual(["click", "headset button"]);
  });

  it("sets the tags for the next recording when off", () => {
    probe.setTags(["click", "Click", "prompt"]);

    expect(probe.snapshot()).toMatchObject({ recording: false, tags: ["click", "prompt"] });
    expect(probe.events()).toEqual([]);
  });

  it("offers typed-in tags after the presets", () => {
    probe.start(["my own test"]);

    expect(probe.snapshot().tagOptions.at(-1)).toBe("my own test");
    expect(probe.snapshot().tagOptions).toContain("media key");
  });

  it("keeps `mark` as a shortcut for start and stop", () => {
    probe.mark("media key");
    expect(probe.snapshot()).toMatchObject({ recording: true, lockedTags: ["media key"] });

    probe.mark();
    expect(probe.isRecording()).toBe(false);
  });

  it("goes on with the recording after a reload", () => {
    probe.start(["click"]);
    probe.exportJson();
    unload();

    load();

    expect(probe.snapshot()).toMatchObject({ recording: true, recordingId: 1, tags: ["click"] });
    expect(kinds()).toEqual(["start", "resume"]);
    expect(JSON.parse(storage.getItem(STATE_KEY) ?? "{}")).toMatchObject({ active: true });
  });

  it("traces `play()`/`pause()` only while recording", () => {
    unload();
    load({ calls: "track" });
    expect(tracker.calls).toBe("track");

    probe.start(["console pause"]);
    expect(tracker.calls).toBe("trace");

    probe.stop();
    expect(tracker.calls).toBe("track");
  });

  describe("automatic stop", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("is off by default", () => {
      probe.start(["prompt"]);
      vi.advanceTimersByTime(24 * 60 * 60_000);

      expect(probe.isRecording()).toBe(true);
      expect(probe.snapshot().autoStopMinutes).toBeNull();
    });

    it("stops after the chosen minutes without activity, and says why", () => {
      const { video } = createPlayerDom();
      probe.start(["click"], { autoStopMinutes: 5 });

      vi.advanceTimersByTime(4 * 60_000);
      video.pause();
      vi.advanceTimersByTime(4 * 60_000);
      expect(probe.isRecording()).toBe(true);

      vi.advanceTimersByTime(60_000);
      expect(probe.isRecording()).toBe(false);
      expect(probe.events().at(-1)).toMatchObject({
        kind: "recording",
        state: "stop",
        reason: "auto",
        idleMinutes: 5,
      });
    });

    it("doesn't count page events and tag changes as activity", () => {
      probe.start(["click"], { autoStopMinutes: 1 });

      vi.advanceTimersByTime(30_000);
      document.dispatchEvent(new Event("visibilitychange"));
      probe.setTags(["prompt"]);
      vi.advanceTimersByTime(30_000);

      expect(probe.isRecording()).toBe(false);
    });

    it("keeps the setting for the next recordings, and can be turned off", () => {
      probe.setAutoStop(1);
      probe.start(["a"]);
      probe.stop();
      expect(probe.events().at(-1)).toMatchObject({ state: "stop", reason: "user" });

      probe.start(["b"]);
      probe.setAutoStop(null);
      vi.advanceTimersByTime(2 * 60_000);

      expect(probe.isRecording()).toBe(true);
      probe.setAutoStop(0);
      expect(probe.snapshot().autoStopMinutes).toBeNull();
    });

    it("waits again after a reload during a recording", () => {
      probe.start(["click"], { autoStopMinutes: 1 });
      unload();

      load();
      vi.advanceTimersByTime(60_000);

      expect(probe.isRecording()).toBe(false);
    });
  });

  it("summarizes per tag for the panel and popup", () => {
    const { video } = createPlayerDom();
    probe.start(["timer"]);
    video.pause();

    const snapshot = probe.snapshot();

    expect(snapshot).toMatchObject({ tags: ["timer"], lateInstall: true, total: 2 });
    expect(snapshot.summary).toEqual([
      { tag: "timer", event: "pause", total: 1, "activation active": 0, native: 1 },
    ]);
    expect(snapshot.recent).toHaveLength(1);
  });

  it("stores events, and exports them all", () => {
    probe.start(["persisted"]);
    const exported = JSON.parse(probe.exportJson()) as ProbeEvent[];

    const stored = new EventStore<ProbeEvent>(storage).events;
    expect(stored.at(-1)).toMatchObject({ kind: "recording", tags: ["persisted"] });
    expect(exported).toEqual(stored);
  });

  it("brings events stored before tags up to date", () => {
    unload();
    storage.setItem(LEGACY_KEY, JSON.stringify([{ kind: "scenario", scenario: "click" }]));

    load();

    expect(probe.events()).toEqual([{ kind: "scenario", tags: ["click"], recording: 0 }]);
  });

  it("clears stored events", () => {
    probe.start(["gone"]);
    probe.exportJson();

    probe.clear();

    expect(probe.events()).toEqual([]);
    expect(storage.getItem(INDEX_KEY)).toBeNull();
  });
});
