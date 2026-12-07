import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { blurActiveElement, findElement, isActiveElement, whenLoaded } from "./dom";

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

  it("polls until the element appears", async () => {
    const promise = findElement("p", { interval: 50 });
    const el = document.createElement("p");

    await vi.advanceTimersByTimeAsync(120);
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(50);

    await expect(promise).resolves.toBe(el);
  });

  it("resolves null after the timeout", async () => {
    const promise = findElement("p", { interval: 50, timeout: 200 });

    await vi.advanceTimersByTimeAsync(250);

    await expect(promise).resolves.toBeNull();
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

describe("whenLoaded", () => {
  it("resolves right away once the document is complete", async () => {
    vi.spyOn(document, "readyState", "get").mockReturnValue("complete");

    await expect(whenLoaded()).resolves.toBeUndefined();
  });

  it("waits for the load event otherwise", async () => {
    vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    const done = vi.fn();

    void whenLoaded().then(done);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();

    window.dispatchEvent(new Event("load"));
    await vi.waitFor(() => expect(done).toHaveBeenCalled());
  });
});
