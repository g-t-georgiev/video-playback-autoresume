/** Minimal contract shared by all UI components. */
export interface Component<E extends HTMLElement = HTMLElement> {
  readonly element: E;
  destroy(): void;
}

type StyleMap = Partial<Record<keyof CSSStyleDeclaration, string | number>>;

/** Creates an element with optional class name and inline styles. */
export function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  { className, style }: { className?: string; style?: StyleMap } = {},
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (style) Object.assign(element.style, style);

  return element;
}
