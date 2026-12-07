import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { DragHandle, placeInViewport } from "./DragHandle";
import { HOST_ID, StatusPane } from "./StatusPane";
import { StatusText } from "./StatusText";
import { ToggleSwitch } from "./ToggleSwitch";

afterEach(() => {
  document.body.replaceChildren();
});

describe("StatusText", () => {
  const text = (status: StatusText) => status.element.querySelector(".status-text")?.textContent;
  const count = (status: StatusText) => status.element.querySelector<HTMLElement>(".status-count")!;

  it("starts with a placeholder and no count", () => {
    const status = new StatusText("Title");

    expect(status.element.querySelector(".status-title")?.textContent).toBe("Title");
    expect(text(status)).toBe("Last: --:--");
    expect(count(status).hidden).toBe(true);
  });

  it("shows the last resume time and counts resumes", () => {
    const status = new StatusText("t");

    status.recordResume(new Date(2026, 0, 1, 9, 3));
    status.recordResume(new Date(2026, 0, 1, 9, 4));

    expect(text(status)).toBe("Last: 09:04");
    expect(count(status).hidden).toBe(false);
    expect(count(status).textContent).toBe("×2");
    expect(status.resumes).toBe(2);
  });

  it("resets time and count", () => {
    const status = new StatusText("t");
    status.recordResume(new Date());

    status.reset();

    expect(text(status)).toBe("Last: --:--");
    expect(count(status).hidden).toBe(true);
  });
});

describe("ToggleSwitch", () => {
  const input = (toggle: ToggleSwitch) => toggle.element.querySelector("input")!;

  it("is unchecked by default and labelled as a switch", () => {
    const toggle = new ToggleSwitch("Toggle it");

    expect(toggle.checked).toBe(false);
    expect(input(toggle).getAttribute("role")).toBe("switch");
    expect(input(toggle).getAttribute("aria-label")).toBe("Toggle it");
    expect(toggle.element.classList.contains("is-on")).toBe(false);
  });

  it("restyles on setChecked without notifying listeners", () => {
    const toggle = new ToggleSwitch("t");
    const listener = vi.fn();
    toggle.onChange(listener);

    toggle.setChecked(true);

    expect(toggle.checked).toBe(true);
    expect(toggle.element.classList.contains("is-on")).toBe(true);
    expect(listener).not.toHaveBeenCalled();
  });

  it("notifies listeners when the user toggles the checkbox", () => {
    const toggle = new ToggleSwitch("t");
    const listener = vi.fn();
    toggle.onChange(listener);
    document.body.append(toggle.element);

    input(toggle).click();

    expect(listener).toHaveBeenCalledWith(true);
    expect(toggle.element.classList.contains("is-on")).toBe(true);
  });

  it("supports unsubscribing", () => {
    const toggle = new ToggleSwitch("t");
    const listener = vi.fn();
    const unsubscribe = toggle.onChange(listener);
    document.body.append(toggle.element);

    unsubscribe();
    input(toggle).click();

    expect(listener).not.toHaveBeenCalled();
  });

  it("detaches and drops listeners on destroy", () => {
    const toggle = new ToggleSwitch("t");
    const listener = vi.fn();
    toggle.onChange(listener);
    document.body.append(toggle.element);

    toggle.destroy();
    input(toggle).click();

    expect(toggle.element.isConnected).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("DragHandle", () => {
  const pointer = (type: string, clientX: number, clientY: number) =>
    new PointerEvent(type, { clientX, clientY, button: 0, bubbles: true });

  function setup(options = {}) {
    const target = document.createElement("div");
    const handle = new DragHandle(target, options);
    target.append(handle.element);
    document.body.append(target);

    vi.spyOn(target, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 100, y: 100, width: 150, height: 40 }),
    );
    vi.spyOn(target, "offsetWidth", "get").mockReturnValue(150);
    vi.spyOn(target, "offsetHeight", "get").mockReturnValue(40);

    return { target, handle };
  }

  it("moves the target with the pointer, keeping the grab offset", () => {
    const { target, handle } = setup();

    handle.element.dispatchEvent(pointer("pointerdown", 105, 110));
    document.dispatchEvent(pointer("pointermove", 305, 210));

    expect(target.style.left).toBe("300px");
    expect(target.style.top).toBe("200px");
    expect(target.style.right).toBe("auto");
    expect(target.style.bottom).toBe("auto");
    expect(target.classList.contains("is-dragging")).toBe(true);
  });

  it("clamps the target inside the viewport", () => {
    const { target, handle } = setup();

    handle.element.dispatchEvent(pointer("pointerdown", 100, 100));
    document.dispatchEvent(pointer("pointermove", -50, 99_999));

    expect(target.style.left).toBe("0px");
    expect(target.style.top).toBe(`${window.innerHeight - 40}px`);
  });

  it("stops following the pointer after release and reports the final position", () => {
    const onDragEnd = vi.fn();
    const { target, handle } = setup({ onDragEnd });

    handle.element.dispatchEvent(pointer("pointerdown", 100, 100));
    document.dispatchEvent(pointer("pointermove", 200, 150));
    document.dispatchEvent(pointer("pointerup", 200, 150));
    document.dispatchEvent(pointer("pointermove", 300, 300));

    expect(target.style.left).toBe("200px");
    expect(target.classList.contains("is-dragging")).toBe(false);
    expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({ left: 200, top: 150 });
  });

  it("doesn't report a click without movement as a move", () => {
    const onDragEnd = vi.fn();
    const { handle } = setup({ onDragEnd });

    handle.element.dispatchEvent(pointer("pointerdown", 100, 100));
    document.dispatchEvent(pointer("pointerup", 100, 100));

    expect(onDragEnd).not.toHaveBeenCalled();
  });
});

describe("placeInViewport", () => {
  it("pulls an element back into a smaller viewport", () => {
    const target = document.createElement("div");
    vi.spyOn(target, "offsetWidth", "get").mockReturnValue(100);
    vi.spyOn(target, "offsetHeight", "get").mockReturnValue(40);

    const placed = placeInViewport(target, { left: 99_999, top: -10 });

    expect(placed).toEqual({ left: window.innerWidth - 100, top: 0 });
  });
});

describe("StatusPane", () => {
  it("mounts a shadow host holding handle, icon, text and toggle", () => {
    const pane = new StatusPane().mount();

    expect(document.getElementById(HOST_ID)).toBe(pane.element);
    expect(pane.root.querySelector("style")).not.toBeNull();
    expect([...pane.pane.children]).toEqual([
      pane.dragHandle.element,
      pane.icon.element,
      pane.statusText.element,
      pane.toggle.element,
    ]);
  });

  it("keeps its markup out of the page's light DOM", () => {
    new StatusPane().mount();

    expect(document.querySelector(".status-switch")).toBeNull();
  });

  it("dims when disabled", () => {
    const pane = new StatusPane().mount();

    pane.setEnabled(true);
    expect(pane.pane.classList.contains("is-off")).toBe(false);

    pane.setEnabled(false);
    expect(pane.pane.classList.contains("is-off")).toBe(true);
  });

  it("restores a saved position", () => {
    const pane = new StatusPane({ position: { left: 12, top: 34 } }).mount();

    expect(pane.pane.style.left).toBe("12px");
    expect(pane.pane.style.top).toBe("34px");
  });

  it("removes itself on destroy", () => {
    const pane = new StatusPane().mount();

    pane.destroy();

    expect(pane.element.isConnected).toBe(false);
  });
});
