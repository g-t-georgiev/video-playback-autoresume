import type { FlagKey } from "../settings";
import { createElement, type Component } from "./Component";
import { moreIcon } from "./icons";

export interface MenuOption {
  key: FlagKey;
  label: string;
}

export type MenuListener = (key: FlagKey, checked: boolean) => void;

/** A "more" button that opens a list of checkboxes for the widget's options. */
export class SettingsMenu implements Component<HTMLDivElement> {
  readonly element: HTMLDivElement;
  readonly button: HTMLButtonElement;
  readonly #panel: HTMLDivElement;
  readonly #inputs = new Map<FlagKey, HTMLInputElement>();
  readonly #listeners = new Set<MenuListener>();

  constructor(options: MenuOption[]) {
    this.element = createElement("div", { className: "status-menu" });

    this.button = createElement("button", { className: "status-menu-button" });
    this.button.type = "button";
    this.button.title = "Options";
    this.button.setAttribute("aria-label", "Options");
    this.button.setAttribute("aria-expanded", "false");
    this.button.append(moreIcon("status-menu-icon"));

    this.#panel = createElement("div", { className: "status-menu-panel" });
    this.#panel.id = "status-menu-panel";
    this.#panel.hidden = true;
    this.button.setAttribute("aria-controls", this.#panel.id);

    for (const { key, label } of options) {
      const row = createElement("label", { className: "status-menu-item" });
      const input = createElement("input");
      input.type = "checkbox";
      input.name = key;
      input.addEventListener("change", () => {
        for (const listener of this.#listeners) listener(key, input.checked);
      });
      row.append(input, createElement("span", { text: label }));
      this.#panel.append(row);
      this.#inputs.set(key, input);
    }

    this.element.append(this.button, this.#panel);
    this.button.addEventListener("click", this.#onToggle);
  }

  get open(): boolean {
    return !this.#panel.hidden;
  }

  /** Reflects an option's value without notifying listeners. */
  set(key: FlagKey, checked: boolean): void {
    const input = this.#inputs.get(key);
    if (input) input.checked = checked;
  }

  /** Listens for options the user changes. Returns an unsubscribe function. */
  onChange(listener: MenuListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  setOpen(open: boolean): void {
    if (open === this.open) return;

    this.#panel.hidden = !open;
    this.button.setAttribute("aria-expanded", String(open));

    if (open) {
      // Open downwards when there's no room above the pane.
      const { top } = this.element.getBoundingClientRect();
      this.#panel.classList.toggle("is-below", top < 140);
      document.addEventListener("pointerdown", this.#onOutsidePointer, true);
      document.addEventListener("keydown", this.#onKeyDown, true);
    } else {
      document.removeEventListener("pointerdown", this.#onOutsidePointer, true);
      document.removeEventListener("keydown", this.#onKeyDown, true);
    }
  }

  destroy(): void {
    this.setOpen(false);
    this.button.removeEventListener("click", this.#onToggle);
    this.#listeners.clear();
    this.element.remove();
  }

  #onToggle = (): void => {
    this.setOpen(!this.open);
  };

  /** Events from inside a shadow root are retargeted, so check the composed path. */
  #onOutsidePointer = (event: Event): void => {
    if (!event.composedPath().includes(this.element)) this.setOpen(false);
  };

  #onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;

    event.stopPropagation();
    this.setOpen(false);
    this.button.focus();
  };
}
