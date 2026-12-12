import { blurActiveElement, findElement, isActiveElement, isPageActive } from "@vpa/dom";
import { isPlayerVideo, isPromptOpen, Selectors } from "@vpa/youtube";
import { MEDIA_SESSION_ACTION_EVENT, Timings } from "../config";

export interface AutoResumerOptions {
  /** Called each time playback is resumed automatically. */
  onResume?: (at: Date) => void;
}

/** Capture phase: media events don't bubble, and the page may stop propagation of its shortcuts. */
const CAPTURE = { capture: true } as const;

/**
 * Keys that play or pause on purpose: Space, and the media keys. A media key
 * reaches the page as a keydown only while its window is focused; otherwise
 * it's a pause in the background, left alone unless the prompt shows up.
 */
const PLAY_KEYS: ReadonlySet<string> = new Set([
  " ",
  "MediaPlayPause",
  "MediaPlay",
  "MediaPause",
  "MediaStop",
]);

/** The user doing something on the page: what opens other confirm dialogs. Not `click`, which the resumer sends itself. */
const USER_ACTION_EVENTS = ["pointerdown", "keydown"] as const;

/**
 * A pause while the page is in the background is:
 * - `waiting` for the prompt,
 * - `blocked` after confirming it, the browser having refused to play in the background,
 * - `returning`, being resumed now that the page is back.
 */
type BackgroundPause = "waiting" | "blocked" | "returning";

/**
 * Resumes playback whenever a player's `<video>` is paused by something other
 * than the user (e.g. the "Continue watching?" prompt), confirming the prompt
 * if it shows up.
 *
 * Listens for `pause`/`play` on the document in the capture phase, so every
 * video is covered, including the ones YouTube swaps in on navigation, with no
 * need to watch the DOM.
 *
 * While the page is in the background (another tab, minimized, or another
 * window focused), focus and input can't tell who paused: focus left on the
 * player is stale, and media keys pause without any DOM event. So there it only
 * resumes when the prompt shows up, and retries once the page is back if the
 * browser refused to play in the background.
 */
export class AutoResumer {
  #video: HTMLVideoElement | null = null;
  #resumeTimer: ReturnType<typeof setTimeout> | undefined;
  #running = false;
  #userPaused = false;
  #lastPlayControlAt = -Infinity;
  #lastPlayerClickAt = -Infinity;
  /** Set while the resumer clicks the dialog itself, so that click isn't taken for the user's. */
  #confirming = false;
  /** Progress of a pause that happened while the page was in the background. */
  #background: BackgroundPause | null = null;
  /** Aborts the background wait for the prompt. */
  #promptWait: AbortController | undefined;

  constructor(private readonly options: AutoResumerOptions = {}) {}

  get running(): boolean {
    return this.#running;
  }

  /**
   * Starts watching. Listeners are attached synchronously; the returned promise
   * settles once an already-open prompt (if any) has been handled.
   */
  async start(): Promise<void> {
    if (this.#running) return;

    this.#running = true;
    this.#userPaused = false;
    this.#video = findPlayerVideo();

    document.addEventListener("pause", this.#onPause, CAPTURE);
    document.addEventListener("play", this.#onPlay, CAPTURE);
    document.addEventListener("visibilitychange", this.#onPageActivity);
    window.addEventListener("focus", this.#onPageActivity);
    window.addEventListener("keydown", this.#onKeyDown, CAPTURE);
    window.addEventListener("click", this.#onClick, CAPTURE);
    window.addEventListener(MEDIA_SESSION_ACTION_EVENT, this.#onMediaSessionAction);

    // The prompt may already be on screen when the script starts.
    const video = this.#video;
    if (!video?.paused) return;

    try {
      const confirmButton = await this.#findConfirmButton();

      if (confirmButton && this.#running) {
        this.#confirm(confirmButton);
        await video.play();
      }
    } catch (error) {
      console.warn(error);
    }
  }

  stop(): void {
    this.#running = false;
    clearTimeout(this.#resumeTimer);
    this.#endBackgroundPause();
    document.removeEventListener("pause", this.#onPause, CAPTURE);
    document.removeEventListener("play", this.#onPlay, CAPTURE);
    document.removeEventListener("visibilitychange", this.#onPageActivity);
    window.removeEventListener("focus", this.#onPageActivity);
    window.removeEventListener("keydown", this.#onKeyDown, CAPTURE);
    window.removeEventListener("click", this.#onClick, CAPTURE);
    window.removeEventListener(MEDIA_SESSION_ACTION_EVENT, this.#onMediaSessionAction);
  }

  #onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === "Space" || PLAY_KEYS.has(event.key)) {
      this.#lastPlayControlAt = performance.now();
    }
  };

  /**
   * A headset button, a media key or the OS media panel ran the page's Media
   * Session handler (see `relayMediaSessionActions`). Headset buttons send no
   * keydown, even to a focused window: this is their only trace.
   *
   * The event comes as the handler starts, and the `pause` it causes is a task
   * queued for after it returns. `pause()` can block for a while (WebKit with
   * GStreamer changes the pipeline's state on the main thread, hundreds of ms
   * on a busy machine), so the input window starts again once the handler is
   * done: in a microtask, which runs as soon as it returns.
   */
  #onMediaSessionAction = (): void => {
    this.#lastPlayControlAt = performance.now();
    queueMicrotask(() => {
      // Unless a pause or play already used it up.
      if (this.#lastPlayControlAt !== -Infinity) this.#lastPlayControlAt = performance.now();
    });
  };

  /** Clicks don't move focus to the player in every engine (e.g. WebKit), so track them too. */
  #onClick = (event: MouseEvent): void => {
    if (this.#confirming) return;

    const target = event.target;

    if (target instanceof Element && target.closest(Selectors.PlayerWrapper)) {
      this.#lastPlayerClickAt = performance.now();
    }
  };

  #onPause = (event: Event): void => {
    const video = event.target;

    if (!isPlayerVideo(video)) return;

    this.#video = video;
    this.#endBackgroundPause();

    // The video reached its end: browsers fire `pause` before `ended`, with
    // `ended` already true. Resuming would replay it from the start.
    if (video.ended) {
      clearTimeout(this.#resumeTimer);
      this.#resetUserInput();
      return;
    }

    if (!isPageActive()) {
      clearTimeout(this.#resumeTimer);
      this.#userPaused = false;
      this.#resetUserInput();
      void this.#resumeOnPrompt(video);
      return;
    }

    // A pause is user-initiated when focus is on the player itself, or when it
    // immediately follows a click inside the player, a Space or media key press,
    // or a Media Session action (e.g. a headset button).
    const focusOnPlayer = [
      Selectors.PlayerWrapper,
      Selectors.PlayButton,
      video,
      video.parentElement,
    ].some(isActiveElement);
    const now = performance.now();
    const recentInput =
      now - this.#lastPlayControlAt < Timings.userInputWindowMs ||
      now - this.#lastPlayerClickAt < Timings.userInputWindowMs;

    this.#userPaused = focusOnPlayer || recentInput;

    if (!this.#userPaused) {
      clearTimeout(this.#resumeTimer);
      this.#resumeTimer = setTimeout(this.#resume, Timings.resumeDelayMs);
      return;
    }

    this.#resetUserInput();
    blurActiveElement();
  };

  #onPlay = (event: Event): void => {
    if (!isPlayerVideo(event.target)) return;

    this.#video = event.target;
    this.#userPaused = false;
    this.#endBackgroundPause();
    this.#resetUserInput();
    blurActiveElement();
  };

  /** The page is back (tab shown or window focused): finish resuming a background pause. */
  #onPageActivity = (): void => {
    const state = this.#background;
    const video = this.#video;

    if ((state !== "waiting" && state !== "blocked") || !isPageActive()) return;

    if (!video?.paused) {
      this.#endBackgroundPause();
      return;
    }

    // Swap the background wait for a short lookup: YouTube may only render
    // the prompt now, as hidden tabs don't render.
    this.#promptWait?.abort();
    this.#promptWait = undefined;
    this.#background = "returning";
    void this.#resumeOnReturn(video, state === "blocked");
  };

  #resetUserInput(): void {
    this.#lastPlayControlAt = -Infinity;
    this.#lastPlayerClickAt = -Infinity;
  }

  #endBackgroundPause(): void {
    this.#promptWait?.abort();
    this.#promptWait = undefined;
    this.#background = null;
  }

  #resume = async (): Promise<void> => {
    // The page may have replaced the element since the pause (YouTube does on
    // navigation). Playing the removed one would run it out of sight, with the
    // player left paused: resume the one that took its place instead.
    if (this.#video && !this.#video.isConnected) this.#video = findPlayerVideo();

    const video = this.#video;

    if (!this.#running || !video?.paused || video.ended || this.#userPaused) return;

    try {
      await video.play();
      this.options.onResume?.(new Date());

      const confirmButton = await this.#findConfirmButton();

      // `stop()` may have been called while waiting for the dialog.
      if (this.#running && confirmButton) this.#confirm(confirmButton);
    } catch (error) {
      console.warn("Couldn't resume video playback.\n", error);
    }
  };

  /**
   * Background pause: wait, for as long as the video stays paused, for the
   * prompt. Without one (e.g. a media key), the pause is left alone. A hidden
   * page doesn't render the prompt, but it opens: see `isPromptOpen`.
   */
  async #resumeOnPrompt(video: HTMLVideoElement): Promise<void> {
    const wait = new AbortController();
    this.#promptWait = wait;
    this.#background = "waiting";

    const confirmButton = await findElement<HTMLButtonElement>(Selectors.ConfirmButton, {
      match: isPromptOpen,
      signal: wait.signal,
    });

    if (!confirmButton || wait.signal.aborted || !this.#running) return;

    this.#promptWait = undefined;
    this.#confirm(confirmButton);
    await this.#playAfterPrompt(video);
  }

  /** The page is back while a background pause is still paused. */
  async #resumeOnReturn(video: HTMLVideoElement, confirmed: boolean): Promise<void> {
    if (!confirmed) {
      const confirmButton = await this.#findConfirmButton();

      // The user may have played, or paused again, meanwhile.
      if (this.#background !== "returning" || !this.#running) return;

      // No prompt: someone paused on purpose, e.g. with a media key.
      if (!confirmButton) {
        this.#endBackgroundPause();
        return;
      }

      this.#confirm(confirmButton);
    }

    await this.#playAfterPrompt(video);
  }

  /**
   * Plays after the prompt was confirmed (YouTube usually resumes by itself).
   * A browser may refuse to play in a background tab: that's retried once the
   * page is back.
   */
  async #playAfterPrompt(video: HTMLVideoElement): Promise<void> {
    const returning = this.#background === "returning";

    try {
      if (video.paused) await video.play();
    } catch (error) {
      console.warn("Couldn't resume video playback.\n", error);
      // `play` or another pause may have settled the pause meanwhile.
      if (this.#background !== null) this.#background = returning ? null : "blocked";
      return;
    }

    this.#endBackgroundPause();
    if (this.#running) this.options.onResume?.(new Date());
  }

  #confirm(button: HTMLButtonElement): void {
    this.#confirming = true;
    try {
      button.click();
    } finally {
      this.#confirming = false;
    }
  }

  /**
   * Short lookup for the prompt, which is already open or about to render.
   * It stops at the user's first key or pointer press: a confirm dialog that
   * opens after that is theirs (e.g. "Unsubscribe?", which shares the
   * prompt's structure), never to be confirmed for them.
   */
  async #findConfirmButton(): Promise<HTMLButtonElement | null> {
    const userActed = new AbortController();
    const onInput = () => userActed.abort();

    for (const type of USER_ACTION_EVENTS) window.addEventListener(type, onInput, CAPTURE);
    try {
      return await findElement<HTMLButtonElement>(Selectors.ConfirmButton, {
        timeout: Timings.confirmButtonTimeoutMs,
        match: isPromptOpen,
        signal: userActed.signal,
      });
    } finally {
      for (const type of USER_ACTION_EVENTS) window.removeEventListener(type, onInput, CAPTURE);
    }
  }
}

function findPlayerVideo(): HTMLVideoElement | null {
  return [...document.querySelectorAll("video")].find(isPlayerVideo) ?? null;
}
