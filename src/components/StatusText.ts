import { formatClock } from "../utils/time";
import { createElement, type Component } from "./Component";

/** Title plus the time playback was last auto-resumed and how often it was this session. */
export class StatusText implements Component<HTMLDivElement> {
  readonly element: HTMLDivElement;
  readonly #text: HTMLSpanElement;
  readonly #count: HTMLSpanElement;
  #resumes = 0;

  constructor(title: string) {
    this.element = createElement("div", { className: "status-info" });
    this.#text = createElement("span", { className: "status-text" });
    this.#count = createElement("span", { className: "status-count" });

    const detail = createElement("span", { className: "status-detail" });
    detail.append(this.#text, this.#count);
    this.element.append(createElement("span", { className: "status-title", text: title }), detail);

    // Announce resumes to screen readers without stealing focus.
    detail.setAttribute("aria-live", "polite");

    this.reset();
  }

  get resumes(): number {
    return this.#resumes;
  }

  /** Records an auto-resume at `date`. */
  recordResume(date: Date): void {
    this.#resumes += 1;
    this.#render(date);
  }

  /** Clears the last resume time and the count. */
  reset(): void {
    this.#resumes = 0;
    this.#render(null);
  }

  destroy(): void {
    this.element.remove();
  }

  #render(date: Date | null): void {
    this.#text.textContent = `Last: ${formatClock(date)}`;
    this.#text.title = date ? `Last resumed ${date.toLocaleString()}` : "Not resumed yet";
    this.#count.textContent = `×${this.#resumes}`;
    this.#count.title = `Resumed ${this.#resumes} time${this.#resumes === 1 ? "" : "s"}`;
    this.#count.hidden = this.#resumes === 0;
  }
}
