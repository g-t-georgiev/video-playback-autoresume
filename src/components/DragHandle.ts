import type { Position } from "../settings";
import { createElement, type Component } from "./Component";

export interface DragHandleOptions {
  /** Called once a drag that moved the target ends, with its final position. */
  onDragEnd?: (position: Position) => void;
}

/**
 * A grip that lets the user drag `target` around the viewport. Uses Pointer
 * Events, so mouse, touch and pen all work.
 */
export class DragHandle implements Component<HTMLSpanElement> {
  readonly element: HTMLSpanElement;

  #dragging = false;
  #moved = false;
  #offsetTop = 0;
  #offsetLeft = 0;

  constructor(
    private readonly target: HTMLElement,
    private readonly options: DragHandleOptions = {},
  ) {
    this.element = createElement("span", { className: "status-drag" });
    this.element.title = "Drag to move";
    this.element.setAttribute("aria-hidden", "true");

    this.element.addEventListener("pointerdown", this.#onGrab);
  }

  destroy(): void {
    this.element.removeEventListener("pointerdown", this.#onGrab);
    this.#onRelease();
    this.element.remove();
  }

  #onGrab = (event: PointerEvent): void => {
    if (this.#dragging || event.button !== 0) return;

    // Keep the grab point under the pointer, wherever on the pane it is.
    const bounds = this.target.getBoundingClientRect();

    event.preventDefault();
    this.#dragging = true;
    this.#moved = false;
    this.#offsetTop = event.clientY - bounds.top;
    this.#offsetLeft = event.clientX - bounds.left;
    this.target.classList.add("is-dragging");

    document.addEventListener("pointerup", this.#onRelease);
    document.addEventListener("pointercancel", this.#onRelease);
    document.addEventListener("pointermove", this.#onMove);
  };

  #onMove = (event: PointerEvent): void => {
    if (!this.#dragging) return;

    this.#moved = true;
    placeInViewport(this.target, {
      top: event.clientY - this.#offsetTop,
      left: event.clientX - this.#offsetLeft,
    });
  };

  #onRelease = (): void => {
    if (!this.#dragging) return;

    this.#dragging = false;
    this.target.classList.remove("is-dragging");

    document.removeEventListener("pointerup", this.#onRelease);
    document.removeEventListener("pointercancel", this.#onRelease);
    document.removeEventListener("pointermove", this.#onMove);

    if (this.#moved) {
      this.options.onDragEnd?.({
        top: parseFloat(this.target.style.top),
        left: parseFloat(this.target.style.left),
      });
    }
  };
}

/** Moves a fixed-position `target` to `position`, kept fully inside the viewport. */
export function placeInViewport(target: HTMLElement, position: Position): Position {
  const clamped = {
    top: clamp(position.top, 0, window.innerHeight - target.offsetHeight),
    left: clamp(position.left, 0, window.innerWidth - target.offsetWidth),
  };

  Object.assign(target.style, {
    top: `${clamped.top}px`,
    left: `${clamped.left}px`,
    bottom: "auto",
    right: "auto",
  });

  return clamped;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}
