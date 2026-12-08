export interface FindElementOptions {
  /** Give up after this many milliseconds. Omit to wait until found. */
  timeout?: number;
  /** Skip matches that aren't rendered, e.g. a closed dialog YouTube keeps in the DOM. */
  visible?: boolean;
  /**
   * Accept only matches that pass this test, rechecked when an attribute that
   * can show or hide an element changes. Replaces `visible`.
   */
  match?: (element: Element) => boolean;
  /** Stop waiting, resolving with `null`, once aborted. */
  signal?: AbortSignal;
}

/** Attribute changes that can show or hide an existing element. */
const VISIBILITY_ATTRIBUTES = ["class", "style", "hidden", "aria-hidden", "open"];

/**
 * Resolves with the first element matching `selector`, waiting for DOM changes
 * (not polling) until one appears. Resolves with `null` once `timeout` elapses
 * or `signal` is aborted.
 */
export function findElement<E extends Element = HTMLElement>(
  selector: string,
  { timeout, visible = false, match: accept, signal }: FindElementOptions = {},
): Promise<E | null> {
  const test = accept ?? (visible ? isVisible : undefined);
  const match = (): E | null => {
    for (const element of document.querySelectorAll<E>(selector)) {
      if (!test || test(element)) return element;
    }
    return null;
  };

  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(null);
      return;
    }

    const found = match();
    if (found) {
      resolve(found);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (element: E | null) => {
      observer.disconnect();
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve(element);
    };
    const onAbort = () => finish(null);
    const observer = new MutationObserver(() => {
      const element = match();
      if (element) finish(element);
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: test !== undefined,
      attributeFilter: test ? VISIBILITY_ATTRIBUTES : undefined,
    });
    signal?.addEventListener("abort", onAbort, { once: true });
    if (timeout !== undefined) timer = setTimeout(() => finish(null), timeout);
  });
}

/** Whether `element` is rendered. Engines without `checkVisibility` treat every element as visible. */
export function isVisible(element: Element): boolean {
  return typeof element.checkVisibility === "function" ? element.checkVisibility() : true;
}

/**
 * Whether the user is looking at the page: its tab is shown (not in the
 * background, not minimized) and its window has focus.
 */
export function isPageActive(): boolean {
  return document.visibilityState === "visible" && document.hasFocus();
}

/** Whether the focused element is `target`, or matches it when `target` is a selector. */
export function isActiveElement(target: string | Element | null | undefined): boolean {
  const active = document.activeElement;

  if (!active || !target) return false;

  return typeof target === "string" ? active.matches(target) : active === target;
}

/** Removes focus from whatever element currently has it. */
export function blurActiveElement(): void {
  (document.activeElement as HTMLElement | null)?.blur?.();
}

/**
 * Resolves once the document has been parsed. There's no need to wait for
 * images and other subresources (`load`): the widget only needs `<body>`.
 */
export function whenReady(): Promise<void> {
  if (document.readyState !== "loading") return Promise.resolve();

  return new Promise((resolve) => {
    document.addEventListener("DOMContentLoaded", () => resolve(), { once: true });
  });
}
