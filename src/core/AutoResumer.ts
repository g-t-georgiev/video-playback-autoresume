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
  #spaceKeyPressed = false;

  constructor(private readonly options: AutoResumerOptions = {}) {}

  get running(): boolean {
    return this.#running;
  }

  async start(): Promise<void> {
    if (this.#running) return;

    this.#running = true;
    this.#userPaused = false;
    this.#video = document.querySelector<HTMLVideoElement>(Selectors.Video);

    try {
      if (this.#video?.paused) {
        const confirmButton = await this.#findConfirmButton();

        if (confirmButton) {
          confirmButton.click();
          await this.#video.play();
        }
      }
    } catch (error) {
      console.warn(error);
    }

    // `stop()` may have been called while awaiting the prompt.
    if (!this.#running) return;

    this.#attachListeners();
    this.#observer = new MutationObserver(this.#syncVideoElement);
    this.#observer.observe(document.body, { childList: true, subtree: true });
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
    window.addEventListener("keyup", this.#onKeyUp);
    this.#video?.addEventListener("pause", this.#onPause);
    this.#video?.addEventListener("play", this.#onPlay);
  }

  #detachListeners(): void {
    window.removeEventListener("keyup", this.#onKeyUp);
    this.#video?.removeEventListener("pause", this.#onPause);
    this.#video?.removeEventListener("play", this.#onPlay);
  }

  #onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === "Space" || event.key === " ") {
      this.#spaceKeyPressed = true;
    }
  };

  #onPause = (): void => {
    const video = this.#video;

    if (!video) return;

    // A pause is considered user-initiated when focus is on the player itself.
    this.#userPaused = [
      Selectors.PlayerWrapper,
      Selectors.PlayButton,
      video,
      video.parentElement,
    ].some(isActiveElement);

    if (!this.#userPaused && !this.#spaceKeyPressed) {
      clearTimeout(this.#resumeTimer);
      this.#resumeTimer = setTimeout(this.#resume, Timings.resumeDelayMs);
      return;
    }

    this.#spaceKeyPressed = false;
    blurActiveElement();
  };

  #onPlay = (): void => {
    this.#userPaused = false;
    this.#spaceKeyPressed = false;
    blurActiveElement();
  };

  #resume = async (): Promise<void> => {
    const video = this.#video;

    if (!this.#running || !video?.paused || this.#userPaused) return;

    try {
      await video.play();
      this.options.onResume?.(new Date());

      const confirmButton = await this.#findConfirmButton();
      confirmButton?.click();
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
