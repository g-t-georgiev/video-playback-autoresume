import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { blurActiveElement, findElement, isActiveElement, isPageActive, whenReady } from "./index";

afterEach(() => {
  document.body.replaceChildren();
});

describe("findElement", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("resolves immediately when the element exists", async () => {
    const el = document.createElement("p");
    document.body.append(el);

    await expect(findElement("p")).resolves.toBe(el);
  });

  it("waits for the element to be added", async () => {
    const promise = findElement("p");
    const el = document.createElement("p");

    await vi.advanceTimersByTimeAsync(120);
    document.body.append(el);

    await expect(promise).resolves.toBe(el);
  });

  it("with `visible`, skips hidden matches until one is shown", async () => {
    const el = document.createElement("p");
    el.hidden = true;
    document.body.append(el);

    const promise = findElement("p", { visible: true });
    await vi.advanceTimersByTimeAsync(50);
    el.hidden = false;

    await expect(promise).resolves.toBe(el);
  });

  it("with `match`, waits until a match passes the test", async () => {
    const el = document.createElement("p");
    el.setAttribute("aria-hidden", "true");
    document.body.append(el);

    const promise = findElement("p", { match: (e) => !e.hasAttribute("aria-hidden") });
    await vi.advanceTimersByTimeAsync(50);
    el.removeAttribute("aria-hidden");

    await expect(promise).resolves.toBe(el);
  });

  it("resolves null after the timeout and stops watching", async () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
    const promise = findElement("p", { timeout: 200 });

    await vi.advanceTimersByTimeAsync(250);

    await expect(promise).resolves.toBeNull();
    expect(disconnect).toHaveBeenCalled();
  });

  it("resolves null once aborted and stops watching", async () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
    const controller = new AbortController();
    const promise = findElement("p", { signal: controller.signal });

    controller.abort();

    await expect(promise).resolves.toBeNull();
    expect(disconnect).toHaveBeenCalled();
  });

  it("resolves null right away when already aborted", async () => {
    document.body.append(document.createElement("p"));

    await expect(findElement("p", { signal: AbortSignal.abort() })).resolves.toBeNull();
  });
});

describe("isPageActive", () => {
  afterEach(() => {
    delete (document as { visibilityState?: unknown }).visibilityState;
  });

  const setVisibility = (value: DocumentVisibilityState) =>
    Object.defineProperty(document, "visibilityState", { value, configurable: true });

  it("is true when the tab is shown and its window focused", () => {
    setVisibility("visible");
    vi.spyOn(document, "hasFocus").mockReturnValue(true);

    expect(isPageActive()).toBe(true);
  });

  it("is false in a background tab or a minimized window", () => {
    setVisibility("hidden");
    vi.spyOn(document, "hasFocus").mockReturnValue(true);

    expect(isPageActive()).toBe(false);
  });

  it("is false when another window has focus", () => {
    setVisibility("visible");
    vi.spyOn(document, "hasFocus").mockReturnValue(false);

    expect(isPageActive()).toBe(false);
  });
});

describe("isActiveElement", () => {
  it("matches the focused element by reference or selector", () => {
    const button = document.createElement("button");
    button.className = "target";
    document.body.append(button);
    button.focus();

    expect(isActiveElement(button)).toBe(true);
    expect(isActiveElement(".target")).toBe(true);
    expect(isActiveElement(".other")).toBe(false);
  });

  it("returns false for missing targets", () => {
    expect(isActiveElement(null)).toBe(false);
    expect(isActiveElement(undefined)).toBe(false);
  });
});

describe("blurActiveElement", () => {
  it("removes focus from the focused element", () => {
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();

    blurActiveElement();

    expect(document.activeElement).not.toBe(input);
  });
});

describe("whenReady", () => {
  it.each(["interactive", "complete"] as const)("resolves right away when %s", async (state) => {
    vi.spyOn(document, "readyState", "get").mockReturnValue(state);

    await expect(whenReady()).resolves.toBeUndefined();
  });

  it("waits for DOMContentLoaded while loading", async () => {
    vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    const done = vi.fn();

    void whenReady().then(done);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();

    document.dispatchEvent(new Event("DOMContentLoaded"));
    await vi.waitFor(() => expect(done).toHaveBeenCalled());
  });
});
