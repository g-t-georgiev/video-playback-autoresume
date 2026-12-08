import type { MediaIntentTracker } from "@vpa/media-intent";
import { isPlayerVideo, isPromptOpen, Selectors } from "@vpa/youtube";
import type { EventData, ProbeEvent } from "./events";
import { reportRows, summaryRows, type Row } from "./report";

/** What the popup shows, read from the page in one call. */
export interface Snapshot {
  scenario: string | null;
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

/** The console API, on `window.mediaProbe`. */
export interface MediaProbe {
  /** Labels the following events with what you're about to do, e.g. `mark("media key")`; `mark()` clears it. */
  mark(label?: string): void;
  /** Prints the recorded play/pause events as a table. */
  report(): void;
  /** Prints verdict counts (and how often user activation was active) per scenario. */
  summary(): void;
  /** All recorded events, oldest first. */
  events(): ProbeEvent[];
  snapshot(recent?: number): Snapshot;
  /** All events as JSON, stacks included. */
  exportJson(): string;
  /** Saves `exportJson()` as a file. */
  download(): void;
  /** Deletes all events, stored ones included. */
  clear(): void;
  /** Calls `listener` after each new event (and after `clear()`); returns a function that stops it. */
  subscribe(listener: () => void): () => void;
}

declare global {
  interface Window {
    mediaProbe?: MediaProbe;
  }
}

export const STORAGE_KEY = "media-probe:events";
const MAX_EVENTS = 5000;
const MAX_FRAMES = 8;
const LIFECYCLE_EVENTS = ["ended", "emptied"] as const;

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

function load(storage: Storage): ProbeEvent[] {
  try {
    return JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]") as ProbeEvent[];
  } catch {
    return [];
  }
}

/**
 * Records what `tracker` sees, plus every play/pause with its verdict and the
 * page's state, into `storage` (the site's `localStorage`, so events survive
 * reloads), and exposes the console API on `window.mediaProbe`.
 */
export function installProbe(
  tracker: MediaIntentTracker,
  storage: Storage = localStorage,
): MediaProbe {
  if (window.mediaProbe) return window.mediaProbe;

  const session = Date.now().toString(36);
  const events = load(storage);
  const mediaIds = new WeakMap<HTMLMediaElement, number>();
  let nextMediaId = 1;
  let scenario: string | null = null;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  const handlers = new Set<string>();
  const lateInstall = document.readyState !== "loading";

  const mediaId = (media: HTMLMediaElement): number => {
    let id = mediaIds.get(media);
    if (id === undefined) mediaIds.set(media, (id = nextMediaId++));
    return id;
  };

  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS);
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(events));
    } catch {
      // Over quota: keep the newer half.
      events.splice(0, events.length >> 1);
    }
  };

  const record = (data: EventData): void => {
    const activation = navigator.userActivation;
    events.push({
      session,
      at: new Date().toISOString(),
      t: Math.round(performance.now()),
      scenario,
      visibility: document.visibilityState,
      focused: document.hasFocus(),
      activation: activation
        ? { active: activation.isActive, hasBeenActive: activation.hasBeenActive }
        : null,
      ...data,
    });
    saveTimer ??= setTimeout(save, 1000);
    notify();
  };

  tracker.onSignal((signal) => {
    switch (signal.kind) {
      case "handler":
        if (signal.registered) handlers.add(signal.action);
        else handlers.delete(signal.action);
        record({
          kind: "handler",
          action: signal.action,
          registered: signal.registered,
          origin: signal.site?.origin ?? null,
          scripts: signal.site?.scripts ?? [],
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
        if (event.target instanceof HTMLMediaElement) {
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

  const probe: MediaProbe = {
    mark(label) {
      scenario = label?.trim() || null;
      record({ kind: "scenario" });
      console.info(`[media-probe] scenario: ${scenario ?? "(none)"}`);
    },
    report: () => console.table(reportRows(events)),
    summary: () => console.table(summaryRows(events)),
    events: () => [...events],
    snapshot: (recent = 30) => ({
      scenario,
      total: events.length,
      lateInstall,
      mediaSession: typeof window.MediaSession === "function",
      handlers: [...handlers],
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
      events.length = 0;
      storage.removeItem(STORAGE_KEY);
      console.info("[media-probe] cleared");
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  record({
    kind: "install",
    url: location.href,
    lateInstall,
    mediaSession: typeof window.MediaSession === "function",
  });
  if (lateInstall) {
    console.warn(
      "[media-probe] Installed after the page started: Media Session handlers registered before now aren't wrapped, so media keys may look 'native'. Load it at document-start.",
    );
  }

  window.mediaProbe = probe;
  return probe;
}
