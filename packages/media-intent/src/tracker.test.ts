import { createPlayerDom } from "@vpa/youtube/testing";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { MediaIntentTracker, type IntentSignal } from "./tracker";

/** A minimal Media Session, as happy-dom has none: handlers run on `trigger()`. */
class FakeMediaSession {
  readonly handlers = new Map<string, MediaSessionActionHandler | null>();
  setActionHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
    this.handlers.set(action, handler);
  }
  trigger(action: MediaSessionAction) {
    this.handlers.get(action)?.({ action });
  }
}

const method = (name: string): unknown =>
  Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, name)?.value;

/** A trusted-looking event: happy-dom can't dispatch real user input. */
function dispatchTrusted(target: EventTarget, event: Event): void {
  Object.defineProperty(event, "isTrusted", { value: true });
  target.dispatchEvent(event);
}

describe("MediaIntentTracker", () => {
  let session: FakeMediaSession;
  let tracker: MediaIntentTracker;
  let signals: IntentSignal[];

  beforeAll(() => {
    vi.stubGlobal("MediaSession", FakeMediaSession);
  });

  beforeEach(() => {
    session = new FakeMediaSession();
    Object.defineProperty(navigator, "mediaSession", { value: session, configurable: true });
    signals = [];
  });

  afterEach(() => {
    tracker.uninstall();
    document.body.replaceChildren();
  });

  const install = (options?: ConstructorParameters<typeof MediaIntentTracker>[0]) => {
    tracker = new MediaIntentTracker(options).install();
    tracker.onSignal((signal) => signals.push(signal));
    return tracker;
  };

  const player = () => createPlayerDom().video;
  /** A player around a plain `<video>`, whose `play`/`pause` come from the (patched) prototype. */
  const plainPlayer = () =>
    createPlayerDom(document.createElement("video") as Parameters<typeof createPlayerDom>[0]).video;

  it("attributes a pause through the page's Media Session handler to media keys", () => {
    install();
    const video = player();
    navigator.mediaSession.setActionHandler("pause", () => video.pause());

    session.trigger("pause");

    expect(signals).toContainEqual({ kind: "action", action: "pause" });
    expect(tracker.assess(video, "pause")).toMatchObject({
      verdict: "media-session",
      userIntent: true,
      lastAction: "pause",
    });
  });

  it("attributes a pause right after trusted input to the user", () => {
    install();
    const video = player();

    dispatchTrusted(video, new MouseEvent("pointerdown", { bubbles: true }));

    expect(tracker.assess(video, "pause")).toMatchObject({
      verdict: "user-input",
      userIntent: true,
    });
  });

  it("ignores untrusted (scripted) input", () => {
    install();
    const video = player();

    video.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));

    expect(tracker.assess(video, "pause").verdict).toBe("native");
  });

  it("never records what's typed into a field", () => {
    install();
    const input = document.createElement("input");
    document.body.append(input);

    dispatchTrusted(input, new KeyboardEvent("keydown", { key: "a", code: "KeyA", bubbles: true }));

    expect(signals).toContainEqual(expect.objectContaining({ kind: "input", key: "<typing>" }));
  });

  it("never records what's typed into a field inside a shadow root", () => {
    install();
    const host = document.createElement("div");
    const input = document.createElement("input");
    host.attachShadow({ mode: "open" }).append(input);
    document.body.append(host);

    dispatchTrusted(
      input,
      new KeyboardEvent("keydown", { key: "a", code: "KeyA", bubbles: true, composed: true }),
    );

    expect(signals).toContainEqual(expect.objectContaining({ kind: "input", key: "<typing>" }));
    expect(signals).not.toContainEqual(expect.objectContaining({ key: "KeyA" }));
  });

  it("leaves out input `ignoreInput` rejects, e.g. on its own UI", () => {
    const panel = document.createElement("div");
    document.body.append(panel);
    install({ ignoreInput: (event) => event.composedPath().includes(panel) });
    const video = player();

    dispatchTrusted(panel, new PointerEvent("pointerdown", { bubbles: true }));
    video.pause();

    expect(signals.filter((signal) => signal.kind === "input")).toEqual([]);
    expect(tracker.assess(video, "pause").verdict).toBe("native");
  });

  it("lets evidence expire after the window", () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(1_000);
    install({ windowMs: 500 });
    const video = player();
    dispatchTrusted(video, new MouseEvent("pointerdown", { bubbles: true }));

    now.mockReturnValue(1_600);

    expect(tracker.assess(video, "pause").verdict).toBe("native");
  });

  describe("calls", () => {
    it("are left alone by default", () => {
      const pause = method("pause");
      install();

      expect(method("pause")).toBe(pause);
    });

    it("tell the page's pauses from the browser's with `track`", () => {
      install({ calls: "track" });
      const video = plainPlayer();

      video.pause();

      expect(signals).toContainEqual(
        expect.objectContaining({ kind: "call", method: "pause", media: video, site: null }),
      );
      expect(tracker.assess(video, "pause").verdict).toBe("unknown");
      expect(tracker.assess(video, "play").verdict).toBe("native");
    });

    it("record who called with `trace`", () => {
      install({ calls: "trace" });
      const video = plainPlayer();

      video.pause();

      const call = signals.find((s) => s.kind === "call");
      const frames = call?.kind === "call" ? (call.site?.frames ?? []) : [];
      expect(frames.length).toBeGreaterThan(0);
      expect(frames.join("\n")).not.toMatch(/mediaIntent|MediaIntentTracker/);
    });

    it("switch between `track` and `trace` while installed", () => {
      install({ calls: "track" });
      const video = plainPlayer();

      tracker.calls = "trace";
      video.pause();
      tracker.calls = "track";
      video.pause();

      const sites = signals.flatMap((s) => (s.kind === "call" ? [s.site] : []));
      expect(sites).toHaveLength(2);
      expect(sites[0]?.frames.length).toBeGreaterThan(0);
      expect(sites[1]).toBeNull();
    });

    it("can't switch to or from `off` while installed", () => {
      install({ calls: "track" });
      expect(() => (tracker.calls = "off")).toThrow(/Can't switch/);
      tracker.uninstall();

      install();
      expect(() => (tracker.calls = "trace")).toThrow(/Can't switch/);
      expect(tracker.calls).toBe("off");
    });

    it("trace handler registrations with `track`, but not when `off`", () => {
      install({ calls: "track" });
      navigator.mediaSession.setActionHandler("pause", () => {});
      tracker.uninstall();
      install();
      navigator.mediaSession.setActionHandler("play", () => {});

      const sites = signals.flatMap((s) => (s.kind === "handler" ? [[s.action, s.site]] : []));
      expect(sites[0]).toEqual(["pause", expect.objectContaining({ origin: expect.any(String) })]);
      expect(sites[1]).toEqual(["play", null]);
    });
  });

  describe("install", () => {
    it("restores what it patched on uninstall", () => {
      const pause = method("pause");
      const handlerSetter = (): unknown =>
        Object.getOwnPropertyDescriptor(FakeMediaSession.prototype, "setActionHandler")?.value;
      const setActionHandler = handlerSetter();

      install({ calls: "track" }).uninstall();

      expect(method("pause")).toBe(pause);
      expect(handlerSetter()).toBe(setActionHandler);
      expect(tracker.installed).toBe(false);
    });

    it("allows one tracker at a time", () => {
      install();

      expect(tracker.install()).toBe(tracker);
      expect(() => new MediaIntentTracker().install()).toThrow(/Another/);
    });

    it("stops reporting from handlers wrapped before uninstalling", () => {
      install();
      navigator.mediaSession.setActionHandler("pause", () => {});
      tracker.uninstall();
      signals.length = 0;

      session.trigger("pause");

      expect(signals).toEqual([]);
    });
  });
});
