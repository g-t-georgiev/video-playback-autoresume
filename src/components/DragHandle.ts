import { createElement, type Component } from "./Component";

/** A grip that lets the user drag `target` around the viewport. */
export class DragHandle implements Component<HTMLSpanElement> {
  readonly element: HTMLSpanElement;

  #dragging = false;
  #offsetTop = 0;
  #offsetLeft = 0;

  constructor(private readonly target: HTMLElement) {
    this.element = createElement("span", {
      className: "status-drag",
      style: {
        display: "inline-block",
        width: "7px",
        height: "30px",
        marginRight: "5px",
        backgroundColor: "#818a93",
        borderRadius: "25px 0 0 25px / 18px 0 0 18px",
        cursor: "grab",
      },
    });
    this.element.title = "Drag auto-confirm status UI";

    this.element.addEventListener("mousedown", this.#onGrab);
  }

  destroy(): void {
    this.element.removeEventListener("mousedown", this.#onGrab);
    this.#onRelease();
    this.element.remove();
  }

  #onGrab = (event: MouseEvent): void => {
    if (this.#dragging) return;

    const bounds = this.element.getBoundingClientRect();

    this.#dragging = true;
    this.#offsetTop = event.clientY - bounds.top;
    this.#offsetLeft = event.clientX - bounds.left;
    this.element.style.cursor = "grabbing";

    document.addEventListener("mouseup", this.#onRelease);
    document.addEventListener("mousemove", this.#onMove);
  };

  #onMove = (event: MouseEvent): void => {
    if (!this.#dragging) return;

    const maxTop = window.innerHeight - this.target.clientHeight;
    const maxLeft = window.innerWidth - this.target.clientWidth;
    const top = clamp(event.clientY - this.#offsetTop, 0, maxTop);
    const left = clamp(event.clientX - this.#offsetLeft, 0, maxLeft);

    Object.assign(this.target.style, {
      top: `${top}px`,
      left: `${left}px`,
      bottom: "auto",
      right: "auto",
    });
  };

  #onRelease = (): void => {
    if (!this.#dragging) return;

    this.#dragging = false;
    this.element.style.cursor = "grab";

    document.removeEventListener("mouseup", this.#onRelease);
    document.removeEventListener("mousemove", this.#onMove);
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
