import { Timings } from "../config";
import { createElement, type Component } from "./Component";
import { brandIcon, closeIcon } from "./icons";
import { toastStyles } from "./styles";

export interface ToastContent {
  title: string;
  detail?: string;
  action?: { label: string; onClick: () => void };
}

/**
 * A short notification at the bottom centre of the screen, e.g. after an
 * auto-resume. It is shown inside the fullscreen element when there is one,
 * hides itself after `duration` ms and waits while hovered or focused.
 */
export class Toast implements Component<HTMLDivElement> {
  readonly element: HTMLDivElement;
  readonly #toast: HTMLDivElement;
  readonly #title: HTMLSpanElement;
  readonly #detail: HTMLSpanElement;
  readonly #action: HTMLButtonElement;
  #onAction: (() => void) | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #held = false;

  constructor(private readonly duration: number = Timings.toastMs) {
    this.element = createElement("div");
    this.element.id = "video-autoresume-toast";
    const root = this.element.attachShadow({ mode: "open" });

    this.#toast = createElement("div", { className: "toast" });
    this.#toast.setAttribute("role", "status");
    this.#toast.hidden = true;

    this.#title = createElement("span", { className: "toast-title" });
    this.#detail = createElement("span", { className: "toast-detail" });
    const text = createElement("span", { className: "toast-text" });
    text.append(this.#title, this.#detail);

    this.#action = createElement("button", { className: "toast-action" });
    this.#action.type = "button";
    this.#action.addEventListener("click", this.#onActionClick);

    const close = createElement("button", { className: "toast-close" });
    close.type = "button";
    close.title = "Dismiss";
    close.setAttribute("aria-label", "Dismiss");
    close.append(closeIcon("toast-close-icon"));
    close.addEventListener("click", () => this.hide());

    this.#toast.append(brandIcon("toast-icon"), text, this.#action, close);
    root.append(createElement("style", { text: toastStyles }), this.#toast);

    for (const type of ["pointerenter", "focusin"] as const) {
      this.#toast.addEventListener(type, this.#hold);
    }
    for (const type of ["pointerleave", "focusout"] as const) {
      this.#toast.addEventListener(type, this.#release);
    }
  }

  get visible(): boolean {
    return !this.#toast.hidden;
  }

  show({ title, detail = "", action }: ToastContent): void {
    // Fullscreen hides everything outside the fullscreen element.
    const parent = document.fullscreenElement ?? document.body;
    if (this.element.parentNode !== parent) parent.append(this.element);

    this.#title.textContent = title;
    this.#detail.textContent = detail;
    this.#detail.hidden = !detail;
    this.#action.hidden = !action;
    this.#action.textContent = action?.label ?? "";
    this.#onAction = action?.onClick ?? null;
    this.#toast.hidden = false;

    this.#schedule();
  }

  hide(): void {
    clearTimeout(this.#timer);
    this.#held = false;
    this.#toast.hidden = true;
  }

  destroy(): void {
    this.hide();
    this.element.remove();
  }

  #schedule(): void {
    clearTimeout(this.#timer);
    if (!this.#held) this.#timer = setTimeout(() => this.hide(), this.duration);
  }

  #hold = (): void => {
    this.#held = true;
    clearTimeout(this.#timer);
  };

  #release = (event: Event): void => {
    // Moving focus within the toast isn't leaving it.
    if (event instanceof FocusEvent && this.#toast.contains(event.relatedTarget as Node | null)) {
      return;
    }
    this.#held = false;
    if (this.visible) this.#schedule();
  };

  #onActionClick = (): void => {
    this.#onAction?.();
    this.hide();
  };
}
