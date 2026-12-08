import { isVisible } from "@vpa/dom";
import { Selectors } from "./selectors";

/**
 * Whether the "Continue watching?" dialog around `button` (its confirm button)
 * is open.
 *
 * The dialog is a Polymer `tp-yt-paper-dialog`: opening it drops `aria-hidden`
 * at once, but it's only rendered in an animation frame, and browsers run none
 * for a hidden page (background tab, minimized window). So while the page is
 * hidden, an open dialog counts even though it isn't rendered. While it's
 * shown, the button must be rendered too, as YouTube keeps closed dialogs in
 * the DOM.
 */
export function isPromptOpen(button: Element): boolean {
  const dialog = button.closest(Selectors.PromptDialog);

  if (dialog?.getAttribute("aria-hidden") === "true") return false;
  if (isVisible(button)) return true;
  return dialog !== null && document.visibilityState === "hidden";
}
