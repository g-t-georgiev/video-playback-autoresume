import type { FlagKey, Position } from "../settings";
import { createElement, type Component } from "./Component";
import { DragHandle, placeInViewport } from "./DragHandle";
import { brandIcon, replayAnimation } from "./icons";
import { SettingsMenu } from "./SettingsMenu";
import { StatusText } from "./StatusText";
import { paneStyles } from "./styles";
import { ToggleSwitch } from "./ToggleSwitch";

export const HOST_ID = "video-autoresume-widget";

export type PaneListener = (key: FlagKey, value: boolean) => void;

export interface StatusPaneOptions {
  /** Where to place the pane; `null` keeps the default bottom-right corner. */
  position?: Position | null;
  /** Called when the user finishes dragging the pane. */
  onMoved?: (position: Position) => void;
}

/**
 * Floating, draggable pane: grip, icon button (collapse/expand), status text,
 * on/off switch and options menu. Collapsed, only the icon shows; it still
 * drags, and a click expands it again. The pane lives in an open shadow root,
 * isolated from the page's styles and scripts' selectors.
 */
export class StatusPane implements Component<HTMLDivElement> {
  /** Shadow host appended to the page. */
  readonly element: HTMLDivElement;
  /** The visible pane inside the shadow root. */
  readonly pane: HTMLDivElement;
  readonly root: ShadowRoot;
  readonly iconButton: HTMLButtonElement;
  readonly statusText: StatusText;
  readonly toggle: ToggleSwitch;
  readonly menu: SettingsMenu;

  readonly #icon: SVGSVGElement;
  readonly #drags: DragHandle[];
  readonly #listeners = new Set<PaneListener>();
  #position: Position | null;
  #collapsed = false;

  constructor({ position = null, onMoved }: StatusPaneOptions = {}) {
    this.element = createElement("div");
    this.element.id = HOST_ID;
    this.root = this.element.attachShadow({ mode: "open" });

    this.pane = createElement("div", { className: "status-pane" });
    this.pane.setAttribute("role", "group");
    this.pane.setAttribute("aria-label", "Video autoresume");

    const grip = createElement("span", { className: "status-drag" });
    grip.title = "Drag to move";
    grip.setAttribute("aria-hidden", "true");

    this.iconButton = createElement("button", { className: "status-icon-button" });
    this.iconButton.type = "button";
    this.#icon = brandIcon("status-icon");
    this.iconButton.append(this.#icon);

    this.statusText = new StatusText("Autoresume");
    this.toggle = new ToggleSwitch("Toggle autoresume");
    this.menu = new SettingsMenu([
      { key: "notify", label: "Notify on resume" },
      { key: "playerButton", label: "Button in player" },
      { key: "collapsed", label: "Collapse to icon" },
    ]);

    this.pane.append(
      grip,
      this.iconButton,
      this.statusText.element,
      this.toggle.element,
      this.menu.element,
    );
    this.root.append(createElement("style", { text: paneStyles }), this.pane);

    const onDragEnd = (moved: Position) => {
      this.#position = moved;
      onMoved?.(moved);
    };
    this.#drags = [
      new DragHandle(grip, this.pane, { onDragEnd }),
      new DragHandle(this.iconButton, this.pane, { onDragEnd }),
    ];

    this.toggle.onChange((enabled) => this.#emit("enabled", enabled));
    this.menu.onChange((key, value) => this.#emit(key, value));
    this.iconButton.addEventListener("click", this.#onIconClick);

    this.#position = position;
    this.set("enabled", this.toggle.checked);
    this.set("collapsed", false);
  }

  mount(parent: HTMLElement = document.body): this {
    parent.append(this.element);
    this.#applyPosition();
    window.addEventListener("resize", this.#applyPosition);
    return this;
  }

  /** Reflects a setting in the UI without notifying listeners. */
  set(key: FlagKey, value: boolean): void {
    this.menu.set(key, value);

    if (key === "enabled") {
      this.toggle.setChecked(value);
      this.pane.classList.toggle("is-off", !value);
    } else if (key === "collapsed") {
      this.#collapsed = value;
      this.pane.classList.toggle("is-collapsed", value);
      this.iconButton.setAttribute("aria-expanded", String(!value));
      this.iconButton.setAttribute(
        "aria-label",
        value ? "Expand autoresume" : "Collapse autoresume",
      );
      this.iconButton.title = value ? "Expand" : "Collapse";
      if (value) this.menu.setOpen(false);
      this.#applyPosition();
    }
  }

  /** Listens for settings the user changes in the pane. Returns an unsubscribe function. */
  onChange(listener: PaneListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Shows the last resume time and spins the icon; `null` resets the time. */
  showResume(at: Date | null): void {
    this.statusText.setLastResumed(at);
    if (at) replayAnimation(this.#icon, "is-spinning");
  }

  destroy(): void {
    window.removeEventListener("resize", this.#applyPosition);
    this.iconButton.removeEventListener("click", this.#onIconClick);
    for (const drag of this.#drags) drag.destroy();
    this.statusText.destroy();
    this.toggle.destroy();
    this.menu.destroy();
    this.#listeners.clear();
    this.element.remove();
  }

  #emit(key: FlagKey, value: boolean): void {
    this.set(key, value);
    for (const listener of this.#listeners) listener(key, value);
  }

  #onIconClick = (): void => {
    this.#emit("collapsed", !this.#collapsed);
  };

  /** Restores a saved position, pulling the pane back into view if the window shrank. */
  #applyPosition = (): void => {
    if (this.#position && this.element.isConnected) placeInViewport(this.pane, this.#position);
  };
}
