import type { Position } from "../settings";
import type { Component } from "./Component";

export interface DragHandleOptions {
  /** Called once a drag that moved the target ends, with its final position. */
  onDragEnd?: (position: Position) => void;
}

/**
 * Pointer travel, in px, after which a press counts as a drag rather than a
 * click. The target follows the pointer from the first pixel either way; this
 * only decides whether releasing saves a position and swallows the click.
 */
const DRAG_THRESHOLD = 3;

interface Size {
  width: number;
  height: number;
}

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
  #size: Size = { width: 0, height: 0 };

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
    this.#size = { width: bounds.width, height: bounds.height };

    document.addEventListener("pointerup", this.#onRelease);
    document.addEventListener("pointercancel", this.#onRelease);
    document.addEventListener("pointermove", this.#onMove);
  };

  #onMove = (event: PointerEvent): void => {
    if (!this.#dragging) return;

    if (!this.#moved) {
      const distance = Math.hypot(event.clientX - this.#startX, event.clientY - this.#startY);
      if (distance >= DRAG_THRESHOLD) {
        this.#moved = true;
        this.target.classList.add("is-dragging");
      }
    }

    event.preventDefault();
    setPlacement(
      this.target,
      clampToViewport(this.#size, {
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

    // Same spot, possibly measured from the other edge: nothing moves.
    const position = toNearestEdge(this.#size, {
      anchor: "left",
      x: parseFloat(this.target.style.left),
      y: parseFloat(this.target.style.top),
    });
    setPlacement(this.target, position);
    this.options.onDragEnd?.(position);
  };
}

function swallowClick(event: Event): void {
  event.preventDefault();
  event.stopPropagation();
}

/**
 * The area `position: fixed` lays out in: the window without its scrollbars.
 * `innerWidth` includes a classic scrollbar, which made a right-anchored pane
 * jump by the scrollbar's width when a drag ended.
 */
function viewport(): Size {
  const root = document.documentElement;
  return {
    width: root.clientWidth || window.innerWidth,
    height: root.clientHeight || window.innerHeight,
  };
}

/** Re-expresses a left-anchored position from whichever side of the viewport is nearer. */
function toNearestEdge(size: Size, { x: left, y }: Position): Position {
  const { width } = viewport();

  return left + size.width / 2 > width / 2
    ? { anchor: "right", x: width - left - size.width, y }
    : { anchor: "left", x: left, y };
}

/** Moves a fixed-position `target` to `position`, kept fully inside the viewport. */
export function placeInViewport(target: HTMLElement, position: Position): Position {
  const { width, height } = target.getBoundingClientRect();
  const clamped = clampToViewport({ width, height }, position);
  setPlacement(target, clamped);
  return clamped;
}

function clampToViewport(size: Size, { anchor, x, y }: Position): Position {
  const { width, height } = viewport();

  return {
    anchor,
    x: clamp(x, 0, width - size.width),
    y: clamp(y, 0, height - size.height),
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
