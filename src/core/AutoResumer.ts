import { Selectors, Timings } from "../config";
import { blurActiveElement, findElement, isActiveElement } from "../utils/dom";

export interface AutoResumerOptions {
  /** Called each time playback is resumed automatically. */
  onResume?: (at: Date) => void;
}

/** Capture phase: media events don't bubble, and the page may stop propagation of its shortcuts. */
const CAPTURE = { capture: true } as const;

/** Whether `video` is a player's main video, not a muted thumbnail preview. */
export function isPlayerVideo(target: EventTarget | null): target is HTMLVideoElement {
  return (
    target instanceof HTMLVideoElement &&
    target.closest(Selectors.PlayerWrapper) !== null &&
    target.closest(Selectors.InlinePreview) === null
  );
}

/**
 * Resumes playback whenever a player's `<video>` is paused by something other
 * than the user (e.g. the "Continue watching?" prompt), confirming the prompt
 * if it shows up.
 *
 * Listens for `pause`/`play` on the document in the capture phase, so every
 * video is covered, including the ones YouTube swaps in on navigation, with no
 * need to watch the DOM.
 */
export class AutoResumer {
  #video: HTMLVideoElement | null = null;
  #resumeTimer: ReturnType<typeof setTimeout> | undefined;
  #running = false;
  #userPaused = false;
  #lastSpaceKeyAt = -Infinity;
  #lastPlayerClickAt = -Infinity;
  /** Set while the resumer clicks the dialog itself, so that click isn't taken for the user's. */
  #confirming = false;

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
    this.#video = [...document.querySelectorAll("video")].find(isPlayerVideo) ?? null;

    document.addEventListener("pause", this.#onPause, CAPTURE);
    document.addEventListener("play", this.#onPlay, CAPTURE);
    window.addEventListener("keydown", this.#onKeyDown, CAPTURE);
    window.addEventListener("click", this.#onClick, CAPTURE);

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
    document.removeEventListener("pause", this.#onPause, CAPTURE);
    document.removeEventListener("play", this.#onPlay, CAPTURE);
    window.removeEventListener("keydown", this.#onKeyDown, CAPTURE);
    window.removeEventListener("click", this.#onClick, CAPTURE);
  }

  #onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === "Space" || event.key === " ") {
      this.#lastSpaceKeyAt = performance.now();
    }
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

  #onPlay = (event: Event): void => {
    if (!isPlayerVideo(event.target)) return;

    this.#video = event.target;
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
      if (this.#running && confirmButton) this.#confirm(confirmButton);
    } catch (error) {
      console.warn("Couldn't resume video playback.\n", error);
    }
  };

  #confirm(button: HTMLButtonElement): void {
    this.#confirming = true;
    try {
      button.click();
    } finally {
      this.#confirming = false;
    }
  }

  #findConfirmButton(): Promise<HTMLButtonElement | null> {
    return findElement<HTMLButtonElement>(Selectors.ConfirmButton, {
      timeout: Timings.confirmButtonTimeoutMs,
      visible: true,
    });
  }
}
