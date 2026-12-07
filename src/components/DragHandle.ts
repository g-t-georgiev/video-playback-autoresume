import type { Position } from "../settings";
import type { Component } from "./Component";

export interface DragHandleOptions {
  /** Called once a drag that moved the target ends, with its final position. */
  onDragEnd?: (position: Position) => void;
}

/** Pointer travel, in px, before a press becomes a drag rather than a click. */
const DRAG_THRESHOLD = 3;

/**
 * Lets the user drag `target` around the viewport by `element` (a grip, or a
 * button that still works as one when clicked without moving). Uses Pointer
 * Events, so mouse, touch and pen all work.
 */
export class DragHandle implements Component<HTMLElement> {
  #dragging = false;
  #moved = false;
  #startX = 0;
  #startY = 0;
  #offsetTop = 0;
  #offsetLeft = 0;

  constructor(
    readonly element: HTMLElement,
    private readonly target: HTMLElement,
    private readonly options: DragHandleOptions = {},
  ) {
    element.addEventListener("pointerdown", this.#onGrab);
  }

  destroy(): void {
    this.element.removeEventListener("pointerdown", this.#onGrab);
    this.#onRelease();
  }

  #onGrab = (event: PointerEvent): void => {
    if (this.#dragging || event.button !== 0) return;

    // Keep the grab point under the pointer, wherever on the pane it is.
    const bounds = this.target.getBoundingClientRect();

    this.#dragging = true;
    this.#moved = false;
    this.#startX = event.clientX;
    this.#startY = event.clientY;
    this.#offsetTop = event.clientY - bounds.top;
    this.#offsetLeft = event.clientX - bounds.left;

    document.addEventListener("pointerup", this.#onRelease);
    document.addEventListener("pointercancel", this.#onRelease);
    document.addEventListener("pointermove", this.#onMove);
  };

  #onMove = (event: PointerEvent): void => {
    if (!this.#dragging) return;

    if (!this.#moved) {
      const distance = Math.hypot(event.clientX - this.#startX, event.clientY - this.#startY);
      if (distance < DRAG_THRESHOLD) return;

      this.#moved = true;
      this.target.classList.add("is-dragging");
    }

    event.preventDefault();
    setPlacement(
      this.target,
      clampToViewport(this.target, {
        anchor: "left",
        x: event.clientX - this.#offsetLeft,
        y: event.clientY - this.#offsetTop,
      }),
    );
  };

  #onRelease = (): void => {
    if (!this.#dragging) return;

    this.#dragging = false;
    this.target.classList.remove("is-dragging");

    document.removeEventListener("pointerup", this.#onRelease);
    document.removeEventListener("pointercancel", this.#onRelease);
    document.removeEventListener("pointermove", this.#onMove);

    if (!this.#moved) return;

    // The click that ends a drag isn't a click on the handle.
    this.element.addEventListener("click", swallowClick, { capture: true, once: true });
    setTimeout(() => this.element.removeEventListener("click", swallowClick, { capture: true }));

    const left = parseFloat(this.target.style.left);
    const position = placeInViewport(this.target, toNearestEdge(this.target, left));
    this.options.onDragEnd?.(position);
  };
}

function swallowClick(event: Event): void {
  event.preventDefault();
  event.stopPropagation();
}

/** Re-expresses a left offset from whichever side of the viewport the target is nearer to. */
function toNearestEdge(target: HTMLElement, left: number): Position {
  const y = parseFloat(target.style.top);
  const right = window.innerWidth - left - target.offsetWidth;

  return left + target.offsetWidth / 2 > window.innerWidth / 2
    ? { anchor: "right", x: right, y }
    : { anchor: "left", x: left, y };
}

/** Moves a fixed-position `target` to `position`, kept fully inside the viewport. */
export function placeInViewport(target: HTMLElement, position: Position): Position {
  const clamped = clampToViewport(target, position);
  setPlacement(target, clamped);
  return clamped;
}

function clampToViewport(target: HTMLElement, { anchor, x, y }: Position): Position {
  return {
    anchor,
    x: clamp(x, 0, window.innerWidth - target.offsetWidth),
    y: clamp(y, 0, window.innerHeight - target.offsetHeight),
  };
}

function setPlacement(target: HTMLElement, { anchor, x, y }: Position): void {
  Object.assign(target.style, {
    top: `${y}px`,
    bottom: "auto",
    left: anchor === "left" ? `${x}px` : "auto",
    right: anchor === "right" ? `${x}px` : "auto",
  });
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}
