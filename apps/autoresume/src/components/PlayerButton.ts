import { Selectors } from "@vpa/youtube";
import { formatClock } from "../utils/time";
import { createElement, type Component } from "./Component";
import { brandIcon } from "./icons";
import { playerButtonStyles } from "./styles";

/** Events after which the player's controls may have been (re)built. */
const PLAYER_EVENTS = ["play", "pause", "loadeddata"] as const;
const NAVIGATION_EVENT = "yt-navigate-finish";

/**
 * An on/off button in the player's control bar, next to captions and settings.
 * Unlike the floating pane it stays visible in fullscreen. YouTube rebuilds
 * the player now and then, so the button re-attaches itself whenever playback
 * starts or stops, or the page navigates.
 */
export class PlayerButton implements Component<HTMLSpanElement> {
  readonly element: HTMLSpanElement;
  readonly button: HTMLButtonElement;
  #active = false;
  #enabled = true;
  #lastResumed: Date | null = null;

  constructor(onClick: () => void) {
    this.element = createElement("span");
    this.element.id = "video-autoresume-player-button";
    // Inline styles win over the player's own rules for its children.
    Object.assign(this.element.style, {
      display: "inline-block",
      height: "100%",
      verticalAlign: "top",
    });
    const root = this.element.attachShadow({ mode: "open" });

    this.button = createElement("button", { className: "player-button" });
    this.button.type = "button";
    this.button.append(brandIcon("player-button-icon"));
    this.button.addEventListener("click", (event) => {
      // Keep the click from reaching the player, which would toggle playback.
      event.stopPropagation();
      onClick();
    });

    root.append(createElement("style", { text: playerButtonStyles }), this.button);
    this.#render();
  }

  /** Shows the button and keeps it attached to the player. */
  enable(): void {
    if (this.#active) return;

    this.#active = true;
    for (const type of PLAYER_EVENTS) document.addEventListener(type, this.#attach, true);
    document.addEventListener(NAVIGATION_EVENT, this.#attach);
    this.#attach();
  }

  /** Removes the button and stops following the player. */
  disable(): void {
    this.#active = false;
    for (const type of PLAYER_EVENTS) document.removeEventListener(type, this.#attach, true);
    document.removeEventListener(NAVIGATION_EVENT, this.#attach);
    this.element.remove();
  }

  setEnabled(enabled: boolean): void {
    this.#enabled = enabled;
    this.#render();
  }

  setLastResumed(date: Date | null): void {
    this.#lastResumed = date;
    this.#render();
  }

  destroy(): void {
    this.disable();
  }

  #attach = (): void => {
    if (!this.#active) return;

    const controls = [...document.querySelectorAll(Selectors.PlayerRightControls)].find(
      (element) => !element.closest(Selectors.InlinePreview),
    );

    if (controls && this.element.parentElement !== controls) controls.prepend(this.element);
  };

  #render(): void {
    const state = this.#enabled ? "on" : "off";
    const last = this.#lastResumed ? ` (last ${formatClock(this.#lastResumed)})` : "";

    this.button.classList.toggle("is-off", !this.#enabled);
    this.button.setAttribute("aria-pressed", String(this.#enabled));
    this.button.setAttribute("aria-label", "Autoresume");
    this.button.title = `Autoresume is ${state}${last}`;
  }
}
