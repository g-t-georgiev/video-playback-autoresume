import { formatClock } from "../utils/time";
import { createElement, type Component } from "./Component";

/** Title plus the time playback was last auto-resumed. */
export class StatusText implements Component<HTMLDivElement> {
  readonly element: HTMLDivElement;
  readonly #text: HTMLSpanElement;

  constructor(title: string) {
    this.element = createElement("div", { className: "status-info" });
    this.#text = createElement("span", { className: "status-text" });
    // Announce resumes to screen readers without stealing focus.
    this.#text.setAttribute("aria-live", "polite");

    this.element.append(
      createElement("span", { className: "status-title", text: title }),
      this.#text,
    );
    this.setLastResumed(null);
  }

  /** Pass `null` to reset the display to `--:--`. */
  setLastResumed(date: Date | null): void {
    this.#text.textContent = `Last: ${formatClock(date)}`;
    this.element.title = date ? `Last resumed ${date.toLocaleString()}` : "Not resumed yet";
  }

  destroy(): void {
    this.element.remove();
  }
}
