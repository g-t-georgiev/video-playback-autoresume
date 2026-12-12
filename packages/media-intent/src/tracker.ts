import { classifyStack, type CallOrigin, type CallSite } from "./stack";
import { DEFAULT_WINDOW_MS, isUserIntent, judge, type Evidence, type Verdict } from "./verdict";

export type MediaMethod = "play" | "pause";
export type CallMode = "off" | "track" | "trace";

/** Raw signals, for diagnostics (e.g. logging every one of them). */
export type IntentSignal =
  | { kind: "handler"; action: MediaSessionAction; registered: boolean; site: CallSite | null }
  | { kind: "action"; action: MediaSessionAction }
  | { kind: "input"; type: string; key: string | null; target: EventTarget | null }
  | { kind: "call"; method: MediaMethod; media: HTMLMediaElement; site: CallSite | null };

export interface Assessment {
  verdict: Verdict;
  /** Whether a person asked for it: media keys, input or the console. */
  userIntent: boolean;
  evidence: Evidence;
  /** `navigator.userActivation.isActive` now (`null` where unsupported). It stays true for ~5 s after input. */
  activation: boolean | null;
  /** The last Media Session action and input, however old. */
  lastAction: MediaSessionAction | null;
  lastInput: string | null;
}

export interface MediaIntentTrackerOptions {
  /**
   * What to learn about `play()`/`pause()` calls, which needs patching
   * `HTMLMediaElement.prototype`:
   * - `off` (default): nothing; a pause without input or media keys is `native`.
   * - `track`: that a call happened (`unknown` origin), telling the page's
   *   calls from the browser's own pauses.
   * - `trace`: who made it, from a stack trace (page script, console,
   *   extension). Costs a stack capture per call: meant for diagnostics.
   *
   * With `track` or `trace`, Media Session handler registrations are traced
   * too: they're rare, and show who registered the handlers. Once installed,
   * `calls` can switch between `track` and `trace` (see the `calls` setter).
   */
  calls?: CallMode;
  /** Evidence older than this doesn't count, in ms. */
  windowMs?: number;
  /**
   * Input to leave out, e.g. on the tracker's own UI: clicks and typing
   * there aren't the user playing or pausing.
   */
  ignoreInput?: (event: Event) => boolean;
}

/** Trusted input that counts as the user's. */
const INPUT_EVENTS = ["pointerdown", "keydown"] as const;
const CAPTURE = { capture: true } as const;

/** The page's own methods, so they're restored exactly, even after other patches. */
type Method<T> = { target: T; name: string; original: unknown };

/** Where the input really happened: inside a shadow root, `event.target` is only its host. */
function inputTarget(event: Event): EventTarget | null {
  return event.composedPath()[0] ?? event.target;
}

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement)
  );
}

/**
 * Stack of the current call, with a higher depth limit (V8 keeps 10 frames by
 * default). Named `mediaIntent*`, like every wrapper here, so `classifyStack`
 * drops these frames: keep the names (don't minify) where stacks are traced.
 */
function mediaIntentCaptureStack(): string | undefined {
  const ErrorWithLimit = Error as ErrorConstructor & { stackTraceLimit?: number };
  const limit = ErrorWithLimit.stackTraceLimit;
  ErrorWithLimit.stackTraceLimit = 50;
  try {
    return new Error().stack;
  } finally {
    ErrorWithLimit.stackTraceLimit = limit;
  }
}

/**
 * Tells who plays and pauses media, combining:
 * - the page's Media Session handlers (OS media panel, media keys, headset
 *   buttons), which it wraps, so it must be installed in the page's own JS
 *   world before the page registers them (`document-start`);
 * - trusted pointer and key input, with `navigator.userActivation`;
 * - optionally, the `play()`/`pause()` calls and their stacks.
 *
 * Only one tracker can be installed at a time, since it patches globals.
 */
export class MediaIntentTracker {
  static #installed: MediaIntentTracker | null = null;

  readonly windowMs: number;
  #calls: CallMode;
  readonly #ignoreInput: MediaIntentTrackerOptions["ignoreInput"];
  readonly #listeners = new Set<(signal: IntentSignal) => void>();
  readonly #lastCalls = new WeakMap<
    HTMLMediaElement,
    { method: MediaMethod; t: number; origin: CallOrigin }
  >();
  #patched: Method<object>[] = [];
  #lastAction: { action: MediaSessionAction; t: number } | null = null;
  #lastInput: { type: string; t: number } | null = null;

  constructor({
    calls = "off",
    windowMs = DEFAULT_WINDOW_MS,
    ignoreInput,
  }: MediaIntentTrackerOptions = {}) {
    this.#calls = calls;
    this.#ignoreInput = ignoreInput;
    this.windowMs = windowMs;
  }

  get calls(): CallMode {
    return this.#calls;
  }

  /**
   * Switches what's learned about `play()`/`pause()` calls, e.g. `trace` only
   * while diagnosing and `track` otherwise. Once installed, only between
   * `track` and `trace`: `off` leaves the prototype unpatched, so switching
   * to or from it would need a reinstall.
   */
  set calls(mode: CallMode) {
    if (this.installed && (mode === "off") !== (this.#calls === "off")) {
      throw new Error(`Can't switch calls from "${this.#calls}" to "${mode}" while installed.`);
    }
    this.#calls = mode;
  }

  get installed(): boolean {
    return MediaIntentTracker.#installed === this;
  }

  install(): this {
    if (this.installed) return this;
    if (MediaIntentTracker.#installed) throw new Error("Another MediaIntentTracker is installed.");

    MediaIntentTracker.#installed = this;
    this.#patchMediaSession();
    if (this.#calls !== "off") this.#patchMediaMethods();
    for (const type of INPUT_EVENTS) window.addEventListener(type, this.#onInput, CAPTURE);
    return this;
  }

  /**
   * Restores the patched methods and stops listening. Handlers the page
   * registered meanwhile stay wrapped, but no longer report anything.
   */
  uninstall(): void {
    if (!this.installed) return;

    for (const { target, name, original } of this.#patched) {
      Object.defineProperty(target, name, { value: original, configurable: true, writable: true });
    }
    this.#patched = [];
    for (const type of INPUT_EVENTS) window.removeEventListener(type, this.#onInput, CAPTURE);
    MediaIntentTracker.#installed = null;
  }

  /** Listens to raw signals; returns a function that stops listening. */
  onSignal(listener: (signal: IntentSignal) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Judges who caused a `play`/`pause` event of `media` that is being dispatched now. */
  assess(media: HTMLMediaElement, type: MediaMethod): Assessment {
    const now = performance.now();
    const ago = (t: number | undefined) => (t === undefined ? null : Math.round(now - t));
    const call = this.#lastCalls.get(media);
    const callMatches = call !== undefined && call.method === type && now - call.t <= this.windowMs;

    const evidence: Evidence = {
      mediaSessionAgoMs: ago(this.#lastAction?.t),
      inputAgoMs: ago(this.#lastInput?.t),
      callOrigin: callMatches ? call.origin : null,
    };
    const verdict = judge(evidence, this.windowMs);

    return {
      verdict,
      userIntent: isUserIntent(verdict),
      evidence,
      activation: navigator.userActivation?.isActive ?? null,
      lastAction: this.#lastAction?.action ?? null,
      lastInput: this.#lastInput?.type ?? null,
    };
  }

  #emit(signal: IntentSignal): void {
    for (const listener of this.#listeners) listener(signal);
  }

  /** Replaces `target[name]`, remembering the original to restore. */
  #patch<T extends object>(target: T, name: string, replacement: unknown): unknown {
    const original = Object.getOwnPropertyDescriptor(target, name)?.value;
    this.#patched.push({ target, name, original });
    Object.defineProperty(target, name, { value: replacement, configurable: true, writable: true });
    return original;
  }

  /** Where the current call comes from, if `trace` is on (or `always`, when calls are patched at all). */
  #mediaIntentSite(always = false): CallSite | null {
    const trace = this.#calls === "trace" || (always && this.#calls !== "off");
    return trace ? classifyStack(mediaIntentCaptureStack()) : null;
  }

  #patchMediaSession(): void {
    const proto = window.MediaSession?.prototype;
    if (!proto) return;

    type SetActionHandler = (
      this: MediaSession,
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null,
    ) => void;

    const mediaIntentOnRegister = (action: MediaSessionAction, registered: boolean) =>
      this.#emit({ kind: "handler", action, registered, site: this.#mediaIntentSite(true) });
    const mediaIntentOnAction = (action: MediaSessionAction) => {
      if (!this.installed) return;
      this.#lastAction = { action, t: performance.now() };
      this.#emit({ kind: "action", action });
    };

    const original = this.#patch(
      proto,
      "setActionHandler",
      function mediaIntentSetActionHandler(
        this: MediaSession,
        action: MediaSessionAction,
        handler: MediaSessionActionHandler | null,
      ) {
        mediaIntentOnRegister(action, handler !== null);

        const wrapped =
          handler &&
          function mediaIntentActionHandler(this: unknown, details: MediaSessionActionDetails) {
            mediaIntentOnAction(details.action);
            return handler.call(this, details);
          };
        return original.call(this, action, wrapped);
      },
    ) as SetActionHandler;
  }

  #patchMediaMethods(): void {
    const proto = HTMLMediaElement.prototype;

    const mediaIntentOnCall = (media: HTMLMediaElement, method: MediaMethod) => {
      const site = this.#mediaIntentSite();
      this.#lastCalls.set(media, {
        method,
        t: performance.now(),
        origin: site?.origin ?? "unknown",
      });
      this.#emit({ kind: "call", method, media, site });
    };

    const play = this.#patch(proto, "play", function mediaIntentPlay(this: HTMLMediaElement) {
      mediaIntentOnCall(this, "play");
      return play.call(this);
    }) as (this: HTMLMediaElement) => Promise<void>;
    const pause = this.#patch(proto, "pause", function mediaIntentPause(this: HTMLMediaElement) {
      mediaIntentOnCall(this, "pause");
      return pause.call(this);
    }) as (this: HTMLMediaElement) => void;
  }

  #onInput = (event: Event): void => {
    if (!event.isTrusted || this.#ignoreInput?.(event)) return;

    this.#lastInput = { type: event.type, t: performance.now() };
    const target = inputTarget(event);
    // Never what's typed into fields, only that a key was pressed.
    const key =
      event instanceof KeyboardEvent
        ? isEditable(target)
          ? "<typing>"
          : event.code || event.key
        : null;
    this.#emit({ kind: "input", type: event.type, key, target });
  };
}
