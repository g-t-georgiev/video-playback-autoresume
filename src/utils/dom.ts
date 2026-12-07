export interface FindElementOptions {
  /** Polling interval in milliseconds. */
  interval?: number;
  /** Give up after this many milliseconds. Omit to poll until found. */
  timeout?: number;
}

/**
 * Resolves with the first element matching `selector`, polling until it appears.
 * Resolves with `null` once `timeout` elapses.
 */
export function findElement<E extends Element = HTMLElement>(
  selector: string,
  { interval = 50, timeout }: FindElementOptions = {},
): Promise<E | null> {
  return new Promise((resolve) => {
    const deadline = timeout === undefined ? Infinity : Date.now() + timeout;

    const poll = () => {
      const element = document.querySelector<E>(selector);

      if (element || Date.now() >= deadline) {
        resolve(element);
        return;
      }

      setTimeout(poll, interval);
    };

    poll();
  });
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

/** Resolves once the document has fully loaded. */
export function whenLoaded(): Promise<void> {
  if (document.readyState === "complete") return Promise.resolve();

  return new Promise((resolve) => {
    window.addEventListener("load", () => resolve(), { once: true });
  });
}
