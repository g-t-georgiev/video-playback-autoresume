import type { CallSite, MediaIntentTracker } from "@vpa/media-intent";
import { isPlayerVideo, isPromptOpen, Selectors } from "@vpa/youtube";
import { upgradeEvent, type EventData, type HandlerInfo, type ProbeEvent } from "./events";
import { reportGroups, reportRows, summaryRows, type Row } from "./report";
import { EventStore } from "./storage";
import { normalizeTags, TAG_PRESETS } from "./tags";

/** What the panel and popup show, read from the page in one call. */
export interface Snapshot {
  /** Whether a recording is running. */
  recording: boolean;
  /** The current (or last) recording's number. */
  recordingId: number;
  /** The selected tags: the recording's while recording, the next one's otherwise. */
  tags: string[];
  /** The tags the running recording started with, which stay until it stops. */
  lockedTags: string[];
  /** Stop after this many minutes without activity, or `null` to record until Stop. */
  autoStopMinutes: number | null;
  /** Every tag to offer: the presets, then the ones typed in. */
  tagOptions: string[];
  total: number;
  lateInstall: boolean;
  /** Whether the browser has the Media Session API. */
  mediaSession: boolean;
  /** Media Session actions the page has a handler for now, e.g. `pause` (media keys). */
  handlers: string[];
  summary: Row[];
  /** The latest play/pause events, newest first. */
  recent: Row[];
}

export interface StartOptions {
  /** See `setAutoStop`. Leave it out to keep the current setting. */
  autoStopMinutes?: number | null;
}

/** The console API, on `window.mediaProbe`. */
export interface MediaProbe {
  /**
   * Starts recording, with at least one tag for what you're about to do, e.g.
   * `start(["media key"])`. Those tags stay until `stop()`. Starting during a
   * recording stops it first.
   */
  start(tags: readonly string[], options?: StartOptions): void;
  /** Stops recording: nothing more is kept, but what's recorded stays. */
  stop(): void;
  /**
   * Sets the selected tags. While recording, the following events get them,
   * and the tags the recording started with are always kept.
   */
  setTags(tags: readonly string[]): void;
  isRecording(): boolean;
  /**
   * Stops recordings after `minutes` without activity (play/pause, input, media keys, calls),
   * or never with `null` (the default). Kept for the next recordings; restarts the wait.
   */
  setAutoStop(minutes: number | null): void;
  /** Shortcut: `mark("media key")` starts a recording with that one tag, `mark()` stops it. */
  mark(label?: string): void;
  /** Prints the recorded play/pause events as a table per tag. */
  report(): void;
  /** Prints verdict counts (and how often user activation was active) per tag. */
  summary(): void;
  /** All recorded events, oldest first. */
  events(): ProbeEvent[];
  /** How many events are recorded, without copying them. */
  total(): number;
  snapshot(recent?: number): Snapshot;
  /** All events as JSON, stacks included. */
  exportJson(): string;
  /** Saves `exportJson()` as a file. */
  download(): void;
  /** Deletes all events, stored ones included. */
  clear(): void;
  /** Calls `listener` after each new event and state change; returns a function that stops it. */
  subscribe(listener: () => void): () => void;
}

declare global {
  interface Window {
    mediaProbe?: MediaProbe;
  }
}

/** The recording state, kept across reloads. */
export const STATE_KEY = "media-probe:recording";
const MAX_FRAMES = 8;
const LIFECYCLE_EVENTS = ["ended", "emptied"] as const;
/** What counts as activity for the automatic stop. */
const ACTIVITY_KINDS = new Set<EventData["kind"]>(["media", "input", "action", "call"]);

interface RecordingState {
  active: boolean;
  /** The current (or last) recording's number. */
  id: number;
  tags: string[];
  locked: string[];
  /** Tags typed in, offered after the presets. */
  custom: string[];
  autoStopMinutes: number | null;
}

/** Short `tag#id.class` description of an element. */
export function describe(target: EventTarget | null): string {
  if (!(target instanceof Element)) return "-";

  const id = target.id ? `#${target.id}` : "";
  const classes = [...target.classList]
    .slice(0, 2)
    .map((c) => `.${c}`)
    .join("");
  return `${target.tagName.toLowerCase()}${id}${classes}`;
}

function loadState(storage: Storage): RecordingState {
  const fallback: RecordingState = {
    active: false,
    id: 0,
    tags: [],
    locked: [],
    custom: [],
    autoStopMinutes: null,
  };
  try {
    const state = { ...fallback, ...JSON.parse(storage.getItem(STATE_KEY) ?? "{}") };
    // A recording can't run without a tag.
    if (state.locked.length === 0) state.active = false;
    return state as RecordingState;
  } catch {
    return fallback;
  }
}

/** A positive number of minutes, or `null` for no automatic stop. */
const autoStop = (minutes: number | null): number | null =>
  typeof minutes === "number" && minutes > 0 ? minutes : null;

const handlerInfo = (action: string, site: CallSite | null): HandlerInfo => ({
  action,
  origin: site?.origin ?? null,
  scripts: site?.scripts ?? [],
});

/**
 * Records what `tracker` sees while a recording runs, plus every play/pause
 * with its verdict and the page's state, into `storage` (the site's
 * `localStorage`, so events survive reloads), and exposes the console API on
 * `window.mediaProbe`.
 *
 * When no recording runs, the tracker's hooks stay in place (they must be
 * installed before the page registers its Media Session handlers), but they
 * do as little as they can: no stacks for `play()`/`pause()`, nothing kept.
 */
export function installProbe(
  tracker: MediaIntentTracker,
  storage: Storage = localStorage,
): MediaProbe {
  if (window.mediaProbe) return window.mediaProbe;

  const session = Date.now().toString(36);
  const store = new EventStore<ProbeEvent>(storage);
  for (const event of store.events) upgradeEvent(event);
  const events = store.events;
  const state = loadState(storage);
  const mediaIds = new WeakMap<HTMLMediaElement, number>();
  let nextMediaId = 1;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  /** The page's current Media Session handlers, kept whether recording or not. */
  const handlers = new Map<string, HandlerInfo>();
  const lateInstall = document.readyState !== "loading";
  const mediaSession = typeof window.MediaSession === "function";

  const mediaId = (media: HTMLMediaElement): number => {
    let id = mediaIds.get(media);
    if (id === undefined) mediaIds.set(media, (id = nextMediaId++));
    return id;
  };

  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    store.flush();
  };

  const saveState = () => {
    try {
      storage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      // Storage full or blocked: the recording goes on, it just won't survive a reload.
    }
  };

  /** Stacks of `play()`/`pause()` only while recording (if the tracker sees calls at all). */
  const applyTracing = () => {
    if (tracker.calls !== "off") tracker.calls = state.active ? "trace" : "track";
  };

  const record = (data: EventData): void => {
    if (!state.active) return;

    const activation = navigator.userActivation;
    store.append({
      session,
      at: new Date().toISOString(),
      t: Math.round(performance.now()),
      tags: [...state.tags],
      recording: state.id,
      visibility: document.visibilityState,
      focused: document.hasFocus(),
      activation: activation
        ? { active: activation.isActive, hasBeenActive: activation.hasBeenActive }
        : null,
      ...data,
    });
    saveTimer ??= setTimeout(save, 1000);
    if (ACTIVITY_KINDS.has(data.kind)) armAutoStop();
    notify();
  };

  /** (Re)starts the wait for the automatic stop, if one is set. */
  const armAutoStop = () => {
    clearTimeout(idleTimer);
    idleTimer = undefined;
    const minutes = state.autoStopMinutes;
    if (!state.active || minutes === null) return;
    idleTimer = setTimeout(() => stopRecording("auto"), minutes * 60_000);
  };

  const stopRecording = (reason: "user" | "auto") => {
    if (!state.active) return;

    record({
      kind: "recording",
      state: "stop",
      reason,
      ...(reason === "auto" ? { idleMinutes: state.autoStopMinutes ?? undefined } : {}),
    });
    // The tags stay selected, to record the same again.
    Object.assign(state, { active: false, locked: [] });
    saveState();
    applyTracing();
    armAutoStop();
    save();
    console.info(
      `[media-probe] stopped recording #${state.id}${reason === "auto" ? " (no activity)" : ""}`,
    );
    notify();
  };

  const recordStart = (phase: "start" | "resume") =>
    record({
      kind: "recording",
      state: phase,
      url: location.href,
      lateInstall,
      mediaSession,
      handlers: [...handlers.values()],
    });

  tracker.onSignal((signal) => {
    if (signal.kind === "handler") {
      // Kept even when not recording, so a recording started later knows them.
      if (signal.registered) handlers.set(signal.action, handlerInfo(signal.action, signal.site));
      else handlers.delete(signal.action);
    }
    if (!state.active) return;

    switch (signal.kind) {
      case "handler":
        record({
          kind: "handler",
          registered: signal.registered,
          ...handlerInfo(signal.action, signal.site),
        });
        break;
      case "action":
        record({ kind: "action", action: signal.action });
        break;
      case "input":
        record({
          kind: "input",
          type: signal.type,
          key: signal.key,
          target: describe(signal.target),
        });
        break;
      case "call":
        record({
          kind: "call",
          method: signal.method,
          media: mediaId(signal.media),
          origin: signal.site?.origin ?? null,
          scripts: signal.site?.scripts ?? [],
          frames: signal.site?.frames.slice(0, MAX_FRAMES) ?? [],
        });
        break;
    }
  });

  for (const type of ["play", "pause"] as const) {
    document.addEventListener(
      type,
      (event) => {
        if (!state.active) return;
        const media = event.target;
        if (!(media instanceof HTMLMediaElement)) return;

        const { activation: _, ...assessment } = tracker.assess(media, type);
        record({
          kind: "media",
          type,
          media: mediaId(media),
          player: isPlayerVideo(media),
          prompt: [...document.querySelectorAll(Selectors.ConfirmButton)].some(isPromptOpen),
          activeElement: describe(document.activeElement),
          playbackState: navigator.mediaSession?.playbackState ?? null,
          ...assessment,
        });
      },
      { capture: true },
    );
  }
  for (const type of LIFECYCLE_EVENTS) {
    document.addEventListener(
      type,
      (event) => {
        if (state.active && event.target instanceof HTMLMediaElement) {
          record({ kind: "lifecycle", type, media: mediaId(event.target) });
        }
      },
      { capture: true },
    );
  }

  document.addEventListener("visibilitychange", () =>
    record({ kind: "page", type: "visibilitychange" }),
  );
  window.addEventListener("focus", () => record({ kind: "page", type: "focus" }));
  window.addEventListener("blur", () => record({ kind: "page", type: "blur" }));
  window.addEventListener("pagehide", save);

  /** Remembers tags typed in, to offer them again. */
  const learn = (tags: readonly string[]) => {
    const known = new Set<string>([...TAG_PRESETS, ...state.custom]);
    state.custom.push(...tags.filter((tag) => !known.has(tag)));
  };

  const probe: MediaProbe = {
    start(tags, options = {}) {
      const clean = normalizeTags(tags);
      if (clean.length === 0) throw new Error("[media-probe] Pick at least one tag to record.");
      if (state.active) probe.stop();

      learn(clean);
      Object.assign(state, { active: true, id: state.id + 1, tags: clean, locked: clean });
      if (options.autoStopMinutes !== undefined)
        state.autoStopMinutes = autoStop(options.autoStopMinutes);
      saveState();
      applyTracing();
      recordStart("start");
      armAutoStop();
      console.info(`[media-probe] recording #${state.id}: ${clean.join(", ")}`);
    },
    stop: () => stopRecording("user"),
    setAutoStop(minutes) {
      state.autoStopMinutes = autoStop(minutes);
      saveState();
      armAutoStop();
      notify();
    },
    setTags(tags) {
      // While recording, the starting tags stay, in front.
      const clean = normalizeTags([...state.locked, ...tags]);
      if (clean.join("\n") === state.tags.join("\n")) return;

      learn(clean);
      state.tags = clean;
      saveState();
      if (state.active) record({ kind: "tags" });
      else notify();
    },
    isRecording: () => state.active,
    mark(label) {
      if (label?.trim()) probe.start([label]);
      else probe.stop();
    },
    report() {
      for (const { tag, rows } of reportGroups(events)) {
        console.group(tag);
        console.table(rows);
        console.groupEnd();
      }
    },
    summary: () => console.table(summaryRows(events)),
    events: () => [...events],
    total: () => events.length,
    snapshot: (recent = 30) => ({
      recording: state.active,
      recordingId: state.id,
      tags: [...state.tags],
      lockedTags: [...state.locked],
      autoStopMinutes: state.autoStopMinutes,
      tagOptions: [...TAG_PRESETS, ...state.custom],
      total: events.length,
      lateInstall,
      mediaSession,
      handlers: [...handlers.keys()],
      summary: summaryRows(events),
      recent: reportRows(events).slice(-recent).reverse(),
    }),
    exportJson() {
      save();
      return JSON.stringify(events, null, 2);
    },
    download() {
      const blob = new Blob([probe.exportJson()], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `media-probe-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    },
    clear() {
      clearTimeout(saveTimer);
      saveTimer = undefined;
      store.clear();
      console.info("[media-probe] cleared");
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  applyTracing();
  if (state.active) {
    recordStart("resume");
    armAutoStop();
    console.info(`[media-probe] recording #${state.id} goes on: ${state.tags.join(", ")}`);
  }
  if (lateInstall) {
    console.warn(
      "[media-probe] Installed after the page started: Media Session handlers registered before now aren't wrapped, so media keys may look 'native'. Load it at document-start.",
    );
  }

  window.mediaProbe = probe;
  return probe;
}
