import { createSvgElement, type Component } from "./Component";

/** The brand mark (play glyph in a resume loop); the loop turns grey when off and spins on resume. */
export class StatusIcon implements Component<SVGSVGElement> {
  readonly element: SVGSVGElement;

  constructor() {
    this.element = createSvgElement("svg", { class: "status-icon", viewBox: "0 0 128 128" }, [
      createSvgElement("path", {
        class: "loop",
        d: "M90.8 34.3 A40 40 0 1 1 50.3 26.4",
        "stroke-width": "12",
        "stroke-linecap": "round",
      }),
      createSvgElement("path", {
        class: "arrow",
        d: "M63.5 21.6 L46.5 16.1 L54.1 36.7 Z",
        "stroke-width": "4",
        "stroke-linejoin": "round",
      }),
      createSvgElement("path", {
        class: "play",
        d: "M55 46.5 L55 81.5 Q55 85 58 83.3 L84.5 66.6 Q87.5 64 84.5 61.4 L58 44.7 Q55 43 55 46.5 Z",
      }),
    ]);
    this.element.setAttribute("aria-hidden", "true");
    this.element.addEventListener("animationend", this.#onAnimationEnd);
  }

  /** Plays a short spin to draw attention to an auto-resume. */
  spin(): void {
    this.element.classList.remove("is-spinning");
    // Force a style flush so removing and re-adding the class restarts the animation.
    void this.element.getBoundingClientRect();
    this.element.classList.add("is-spinning");
  }

  destroy(): void {
    this.element.removeEventListener("animationend", this.#onAnimationEnd);
    this.element.remove();
  }

  #onAnimationEnd = (): void => {
    this.element.classList.remove("is-spinning");
  };
}
