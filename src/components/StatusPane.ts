import { createElement, type Component } from "./Component";
import { DragHandle } from "./DragHandle";
import { StatusText } from "./StatusText";
import { ToggleSwitch } from "./ToggleSwitch";

/** Floating, draggable pane combining the drag handle, status text and toggle. */
export class StatusPane implements Component<HTMLDivElement> {
  readonly element: HTMLDivElement;
  readonly dragHandle: DragHandle;
  readonly statusText: StatusText;
  readonly toggle: ToggleSwitch;

  constructor() {
    this.element = createElement("div", {
      style: {
        boxSizing: "border-box",
        position: "fixed",
        right: "20px",
        bottom: "10px",
        minWidth: "156px",
        display: "flex",
        alignItems: "center",
        padding: "0 6px 0 0",
        backgroundColor: "rgba(0, 0, 0, 0.6)",
        color: "#ffffff",
        fontFamily: "Arial, sans-serif",
        fontSize: "12px",
        zIndex: 9999,
        border: "1px solid rgba(255, 255, 255, 0.5)",
        borderRadius: "25px 34px 34px 25px / 18px 34px 34px 18px",
        userSelect: "none",
        overflow: "visible",
        transform: "translate3d(0, 0, 0)",
      },
    });

    this.dragHandle = new DragHandle(this.element);
    this.statusText = new StatusText();
    this.toggle = new ToggleSwitch("Toggle auto-confirm");

    this.element.append(this.dragHandle.element, this.statusText.element, this.toggle.element);
  }

  mount(parent: HTMLElement = document.body): this {
    parent.append(this.element);
    return this;
  }

  destroy(): void {
    this.dragHandle.destroy();
    this.statusText.destroy();
    this.toggle.destroy();
    this.element.remove();
  }
}
