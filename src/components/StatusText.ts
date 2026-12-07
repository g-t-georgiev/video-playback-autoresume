import { formatClock } from "../utils/time";
import { createElement, type Component } from "./Component";

/** Shows the time playback was last auto-resumed. */
export class StatusText implements Component<HTMLSpanElement> {
  readonly element: HTMLSpanElement;

  constructor() {
    this.element = createElement("span", {
      className: "status-text",
      style: { minWidth: "60px", marginRight: "5px" },
    });

    this.setLastResumed(null);
  }

  /** Pass `null` to reset the display to `--:--`. */
  setLastResumed(date: Date | null): void {
    this.element.textContent = `Last: ${formatClock(date)}`;
  }

  destroy(): void {
    this.element.remove();
  }
}
