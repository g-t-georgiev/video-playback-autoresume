/** Minimal contract shared by all UI components. */
export interface Component<E extends Element = HTMLElement> {
  readonly element: E;
  destroy(): void;
}

/** Creates an element with an optional class name and text. */
export function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  { className, text }: { className?: string; text?: string } = {},
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;

  return element;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Creates an SVG element. Built node by node rather than from markup, since
 * YouTube enforces Trusted Types and rejects plain strings passed to `innerHTML`.
 */
export function createSvgElement<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  children: SVGElement[] = [],
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);

  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);

  return element;
}
