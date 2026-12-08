import { createSvgElement } from "./Component";

/**
 * The brand mark: a play glyph in a clockwise resume loop. Style it with the
 * `.loop`, `.arrow` and `.play` classes; it is decorative (`aria-hidden`).
 */
export function brandIcon(className: string): SVGSVGElement {
  const svg = createSvgElement("svg", { class: className, viewBox: "0 0 128 128" }, [
    createSvgElement("path", {
      class: "loop",
      d: "M90.8 34.3 A40 40 0 1 1 50.3 26.4",
      fill: "none",
      "stroke-width": "12",
      "stroke-linecap": "round",
    }),
    createSvgElement("path", {
      class: "arrow",
      d: "M63.5 21.6 L46.5 16.1 L54.1 36.7 Z",
      "stroke-width": "4",
      "stroke-linejoin": "round",
    }),
    createSvgElement("path", {
      class: "play",
      d: "M55 46.5 L55 81.5 Q55 85 58 83.3 L84.5 66.6 Q87.5 64 84.5 61.4 L58 44.7 Q55 43 55 46.5 Z",
    }),
  ]);
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

/** A 24 × 24 stroke icon from path data. */
function strokeIcon(className: string, d: string): SVGSVGElement {
  const svg = createSvgElement(
    "svg",
    {
      class: className,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
    },
    [createSvgElement("path", { d })],
  );
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

export const moreIcon = (className: string) =>
  strokeIcon(className, "M6 12h.01M12 12h.01M18 12h.01");

export const closeIcon = (className: string) => strokeIcon(className, "M6 6l12 12M18 6L6 18");

/** Restarts a one-shot CSS animation driven by `className`. */
export function replayAnimation(element: Element, className: string): void {
  element.classList.remove(className);
  // Force a style flush so re-adding the class restarts the animation.
  void element.getBoundingClientRect();
  element.classList.add(className);
  element.addEventListener("animationend", () => element.classList.remove(className), {
    once: true,
  });
}
