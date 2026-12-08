export interface PageStateOptions {
  /** Called on every real or emulated visibility/focus change. */
  onChange: (description: string) => void;
}

/**
 * Emulates the page being in the background (hidden tab, minimized window, or
 * another window focused) for the widget, which runs in this same JS world.
 *
 * Browsers under automation (and a page you're clicking on) are always shown
 * and focused, so this overrides `document.visibilityState`, `document.hidden`
 * and `document.hasFocus()`, and fires the events a real switch would. It
 * can also refuse `play()` while emulating, as autoplay policies may in
 * background tabs. The browser extension's content script runs in an isolated
 * world and doesn't see these overrides: test it with a real tab switch.
 */
export class PageStateEmulator {
  #background = false;
  #refusePlay = false;

  constructor(private readonly options: PageStateOptions) {
    // Log real changes too, e.g. while testing by hand with a timer.
    document.addEventListener("visibilitychange", () => this.#report("visibilitychange"));
    window.addEventListener("focus", () => this.#report("focus"));
    window.addEventListener("blur", () => this.#report("blur"));

    const nativePlay = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "play")
      ?.value as (this: HTMLMediaElement) => Promise<void>;
    const refused = () => this.#background && this.#refusePlay;

    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (refused()) {
        return Promise.reject(
          new DOMException("play() refused in the background (emulated)", "NotAllowedError"),
        );
      }
      return nativePlay.call(this);
    };
  }

  get background(): boolean {
    return this.#background;
  }

  set background(value: boolean) {
    if (value === this.#background) return;
    this.#background = value;

    if (value) {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      Object.defineProperty(document, "hidden", { value: true, configurable: true });
      Object.defineProperty(document, "hasFocus", { value: () => false, configurable: true });
      window.dispatchEvent(new Event("blur"));
      document.dispatchEvent(new Event("visibilitychange"));
    } else {
      // Drop the overrides: the prototype's real getters take over again.
      for (const key of ["visibilityState", "hidden", "hasFocus"]) {
        delete (document as unknown as Record<string, unknown>)[key];
      }
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
    }
  }

  /** Whether `play()` is refused while emulating the background. */
  set refusePlay(value: boolean) {
    this.#refusePlay = value;
  }

  #report(event: string): void {
    const emulated = this.#background ? " (emulated)" : "";
    this.options.onChange(
      `Page ${event}: ${document.visibilityState}, ${document.hasFocus() ? "focused" : "unfocused"}${emulated}`,
    );
  }
}
