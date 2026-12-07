import type { Position } from "../settings";
import { createElement, type Component } from "./Component";
import { DragHandle, placeInViewport } from "./DragHandle";
import { StatusIcon } from "./StatusIcon";
import { StatusText } from "./StatusText";
import { paneStyles } from "./styles";
import { ToggleSwitch } from "./ToggleSwitch";

export const HOST_ID = "video-autoresume-widget";

export interface StatusPaneOptions {
  /** Where to place the pane; `null` keeps the default bottom-right corner. */
  position?: Position | null;
  /** Called when the user finishes dragging the pane. */
  onMoved?: (position: Position) => void;
}

/**
 * Floating, draggable pane: drag handle, icon, status text and toggle. It lives
 * in an open shadow root, isolated from the page's styles and scripts' selectors.
 */
export class StatusPane implements Component<HTMLDivElement> {
  /** Shadow host appended to the page. */
  readonly element: HTMLDivElement;
  /** The visible pane inside the shadow root. */
  readonly pane: HTMLDivElement;
  readonly root: ShadowRoot;
  readonly dragHandle: DragHandle;
  readonly icon: StatusIcon;
  readonly statusText: StatusText;
  readonly toggle: ToggleSwitch;

  #position: Position | null;

  constructor({ position = null, onMoved }: StatusPaneOptions = {}) {
    this.element = createElement("div");
    this.element.id = HOST_ID;
    this.root = this.element.attachShadow({ mode: "open" });

    this.pane = createElement("div", { className: "status-pane" });
    this.pane.setAttribute("role", "group");
    this.pane.setAttribute("aria-label", "Video autoresume");

    this.dragHandle = new DragHandle(this.pane, {
      onDragEnd: (moved) => {
        this.#position = moved;
        onMoved?.(moved);
      },
    });
    this.icon = new StatusIcon();
    this.statusText = new StatusText("Autoresume");
    this.toggle = new ToggleSwitch("Toggle autoresume");
    this.toggle.onChange((enabled) => this.#renderEnabled(enabled));

    this.pane.append(
      this.dragHandle.element,
      this.icon.element,
      this.statusText.element,
      this.toggle.element,
    );
    this.root.append(createElement("style", { text: paneStyles }), this.pane);

    this.#position = position;
    this.#renderEnabled(this.toggle.checked);
  }

  mount(parent: HTMLElement = document.body): this {
    parent.append(this.element);
    this.#applyPosition();
    window.addEventListener("resize", this.#applyPosition);
    return this;
  }

  /** Reflects the on/off state without notifying toggle listeners. */
  setEnabled(enabled: boolean): void {
    this.toggle.setChecked(enabled);
    this.#renderEnabled(enabled);
  }

  /** Records an auto-resume in the status text and spins the icon. */
  showResume(at: Date): void {
    this.statusText.recordResume(at);
    this.icon.spin();
  }

  destroy(): void {
    window.removeEventListener("resize", this.#applyPosition);
    this.dragHandle.destroy();
    this.icon.destroy();
    this.statusText.destroy();
    this.toggle.destroy();
    this.element.remove();
  }

  #renderEnabled(enabled: boolean): void {
    this.pane.classList.toggle("is-off", !enabled);
  }

  /** Restores a saved position, pulling the pane back into view if the window shrank. */
  #applyPosition = (): void => {
    if (this.#position) placeInViewport(this.pane, this.#position);
  };
}
