import { createElement, type Component } from "./Component";

const CssVar = {
  bgColor: "--bg-color",
  paddingBlock: "--padding-block",
  paddingInline: "--padding-inline",
  translateX: "--translate-x",
} as const;

const Colors = { on: "#008000", off: "#800000" } as const;

export type ToggleListener = (checked: boolean) => void;

/** An accessible on/off switch backed by a hidden checkbox. */
export class ToggleSwitch implements Component<HTMLLabelElement> {
  readonly element: HTMLLabelElement;
  readonly #input: HTMLInputElement;
  readonly #listeners = new Set<ToggleListener>();

  constructor(label: string) {
    this.element = createElement("label", {
      className: "status-switch",
      style: {
        position: "relative",
        display: "inline-block",
        width: "34px",
        aspectRatio: "2 / 1",
        marginInline: "auto 5px",
        cursor: "pointer",
        backgroundColor: `var(${CssVar.bgColor})`,
        transition: "0.4s",
        borderRadius: "34px",
      },
    });
    this.element.title = label;
    this.element.setAttribute("aria-label", label);
    this.element.style.setProperty(CssVar.paddingBlock, "2px");
    this.element.style.setProperty(CssVar.paddingInline, "2px");

    this.#input = createElement("input", {
      style: { opacity: 0, width: 0, height: 0 },
    });
    this.#input.type = "checkbox";
    this.#input.name = "autoConfirm";

    const thumb = createElement("span", {
      className: "status-switch-thumb",
      style: {
        position: "absolute",
        top: `var(${CssVar.paddingBlock})`,
        left: `var(${CssVar.paddingInline})`,
        width: `calc(50% - var(${CssVar.paddingInline}) * 2)`,
        aspectRatio: "1",
        backgroundColor: "#ffffff",
        borderRadius: "50%",
        transition: "0.4s",
        transform: `translateX(var(${CssVar.translateX}))`,
      },
    });

    this.element.append(this.#input, thumb);

    this.#input.addEventListener("focus", this.#onFocus);
    this.#input.addEventListener("blur", this.#onBlur);
    this.#input.addEventListener("change", this.#onChange);

    this.#render();
  }

  get checked(): boolean {
    return this.#input.checked;
  }

  /** Updates the switch and notifies listeners, as if the user toggled it. */
  setChecked(checked: boolean): void {
    this.#input.checked = checked;
    this.#onChange();
  }

  onChange(listener: ToggleListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  destroy(): void {
    this.#input.removeEventListener("focus", this.#onFocus);
    this.#input.removeEventListener("blur", this.#onBlur);
    this.#input.removeEventListener("change", this.#onChange);
    this.#listeners.clear();
    this.element.remove();
  }

  #render(): void {
    const { style } = this.element;

    style.setProperty(CssVar.bgColor, this.checked ? Colors.on : Colors.off);
    style.setProperty(
      CssVar.translateX,
      this.checked ? `calc(100% + var(${CssVar.paddingInline}) * 2)` : "0",
    );
  }

  #onChange = (): void => {
    this.#render();
    for (const listener of this.#listeners) listener(this.checked);
  };

  #onFocus = (): void => {
    this.element.style.setProperty("box-shadow", "0 0 1px #2196F3");
  };

  #onBlur = (): void => {
    this.element.style.removeProperty("box-shadow");
  };
}
