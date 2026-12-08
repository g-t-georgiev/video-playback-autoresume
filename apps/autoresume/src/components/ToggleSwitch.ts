import { createElement, type Component } from "./Component";

export type ToggleListener = (checked: boolean) => void;

/** An accessible on/off switch backed by a visually hidden checkbox (`role="switch"`). */
export class ToggleSwitch implements Component<HTMLLabelElement> {
  readonly element: HTMLLabelElement;
  readonly #input: HTMLInputElement;
  readonly #listeners = new Set<ToggleListener>();

  constructor(label: string) {
    this.element = createElement("label", { className: "status-switch" });
    this.element.title = label;

    this.#input = createElement("input");
    this.#input.type = "checkbox";
    this.#input.name = "autoResume";
    this.#input.setAttribute("role", "switch");
    this.#input.setAttribute("aria-label", label);

    this.element.append(this.#input, createElement("span", { className: "status-switch-thumb" }));
    this.#input.addEventListener("change", this.#onChange);

    this.#render();
  }

  get checked(): boolean {
    return this.#input.checked;
  }

  /**
   * Updates the switch without notifying listeners: those only hear about the
   * user's own changes, so state applied from storage isn't written back.
   */
  setChecked(checked: boolean): void {
    this.#input.checked = checked;
    this.#render();
  }

  /** Listens for changes made by the user. Returns an unsubscribe function. */
  onChange(listener: ToggleListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  destroy(): void {
    this.#input.removeEventListener("change", this.#onChange);
    this.#listeners.clear();
    this.element.remove();
  }

  #render(): void {
    this.element.classList.toggle("is-on", this.checked);
  }

  #onChange = (): void => {
    this.#render();
    for (const listener of this.#listeners) listener(this.checked);
  };
}
