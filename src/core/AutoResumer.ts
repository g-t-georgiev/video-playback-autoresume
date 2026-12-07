import { Selectors, Timings } from "../config";
import { blurActiveElement, findElement, isActiveElement } from "../utils/dom";

export interface AutoResumerOptions {
  /** Called each time playback is resumed automatically. */
  onResume?: (at: Date) => void;
}

/**
 * Watches the page's `<video>` element and resumes playback whenever it is
 * paused by something other than the user (e.g. the "Continue watching?" prompt),
 * confirming the prompt if it shows up.
 */
export class AutoResumer {
  #video: HTMLVideoElement | null = null;
  #observer: MutationObserver | null = null;
  #resumeTimer: ReturnType<typeof setTimeout> | undefined;
  #running = false;
  #userPaused = false;
  #lastSpaceKeyAt = -Infinity;
  #lastPlayerClickAt = -Infinity;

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
    this.#video = document.querySelector<HTMLVideoElement>(Selectors.Video);

    this.#attachListeners();
    this.#observer = new MutationObserver(this.#syncVideoElement);
    this.#observer.observe(document.body, { childList: true, subtree: true });

    // The prompt may already be on screen when the script starts.
    const video = this.#video;
    if (!video?.paused) return;

    try {
      const confirmButton = await this.#findConfirmButton();

      if (confirmButton && this.#running) {
        confirmButton.click();
        await video.play();
      }
    } catch (error) {
      console.warn(error);
    }
  }

  stop(): void {
    this.#running = false;
    clearTimeout(this.#resumeTimer);
    this.#observer?.disconnect();
    this.#observer = null;
    this.#detachListeners();
  }

  /** YouTube swaps the `<video>` element on navigation; follow it. */
  #syncVideoElement = (): void => {
    const video = document.querySelector<HTMLVideoElement>(Selectors.Video);

    if (video === this.#video) return;

    this.#detachListeners();
    this.#video = video;
    this.#attachListeners();
  };

  #attachListeners(): void {
    // Capture phase: the page may stop propagation of its own shortcuts.
    window.addEventListener("keydown", this.#onKeyDown, { capture: true });
    window.addEventListener("click", this.#onClick, { capture: true });
    this.#video?.addEventListener("pause", this.#onPause);
    this.#video?.addEventListener("play", this.#onPlay);
  }

  #detachListeners(): void {
    window.removeEventListener("keydown", this.#onKeyDown, { capture: true });
    window.removeEventListener("click", this.#onClick, { capture: true });
    this.#video?.removeEventListener("pause", this.#onPause);
    this.#video?.removeEventListener("play", this.#onPlay);
  }

  #onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === "Space" || event.key === " ") {
      this.#lastSpaceKeyAt = performance.now();
    }
  };

  /** Clicks don't move focus to the player in every engine (e.g. WebKit), so track them too. */
  #onClick = (event: MouseEvent): void => {
    const target = event.target;

    if (target instanceof Element && target.closest(Selectors.PlayerWrapper)) {
      this.#lastPlayerClickAt = performance.now();
    }
  };

  #onPause = (): void => {
    const video = this.#video;

    if (!video) return;

    // A pause is user-initiated when focus is on the player itself, or when it
    // immediately follows a click inside the player or a Space key press.
    const focusOnPlayer = [
      Selectors.PlayerWrapper,
      Selectors.PlayButton,
      video,
      video.parentElement,
    ].some(isActiveElement);
    const now = performance.now();
    const recentInput =
      now - this.#lastSpaceKeyAt < Timings.userInputWindowMs ||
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

  #onPlay = (): void => {
    this.#userPaused = false;
    this.#resetUserInput();
    blurActiveElement();
  };

  #resetUserInput(): void {
    this.#lastSpaceKeyAt = -Infinity;
    this.#lastPlayerClickAt = -Infinity;
  }

  #resume = async (): Promise<void> => {
    const video = this.#video;

    if (!this.#running || !video?.paused || this.#userPaused) return;

    try {
      await video.play();
      this.options.onResume?.(new Date());

      const confirmButton = await this.#findConfirmButton();

      // `stop()` may have been called while waiting for the dialog.
      if (this.#running) confirmButton?.click();
    } catch (error) {
      console.warn("Couldn't resume video playback.\n", error);
    }
  };

  #findConfirmButton(): Promise<HTMLButtonElement | null> {
    return findElement<HTMLButtonElement>(Selectors.ConfirmButton, {
      interval: Timings.pollIntervalMs,
      timeout: Timings.confirmButtonTimeoutMs,
    });
  }
}
