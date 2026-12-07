import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { DragHandle } from "./DragHandle";
import { StatusPane } from "./StatusPane";
import { StatusText } from "./StatusText";
import { ToggleSwitch } from "./ToggleSwitch";

afterEach(() => {
  document.body.replaceChildren();
});

describe("StatusText", () => {
  it("starts with a placeholder and shows the last resume time", () => {
    const text = new StatusText();
    expect(text.element.textContent).toBe("Last: --:--");

    text.setLastResumed(new Date(2026, 0, 1, 9, 3));
    expect(text.element.textContent).toBe("Last: 09:03");

    text.setLastResumed(null);
    expect(text.element.textContent).toBe("Last: --:--");
  });
});

describe("ToggleSwitch", () => {
  const input = (toggle: ToggleSwitch) => toggle.element.querySelector("input")!;

  it("is unchecked by default and labelled", () => {
    const toggle = new ToggleSwitch("Toggle it");

    expect(toggle.checked).toBe(false);
    expect(toggle.element.getAttribute("aria-label")).toBe("Toggle it");
    expect(toggle.element.style.getPropertyValue("--bg-color")).toBe("#800000");
  });

  it("notifies listeners and restyles on setChecked", () => {
    const toggle = new ToggleSwitch("t");
    const listener = vi.fn();
    toggle.onChange(listener);

    toggle.setChecked(true);

    expect(listener).toHaveBeenCalledWith(true);
    expect(toggle.element.style.getPropertyValue("--bg-color")).toBe("#008000");
  });

  it("notifies listeners when the user toggles the checkbox", () => {
    const toggle = new ToggleSwitch("t");
    const listener = vi.fn();
    toggle.onChange(listener);
    document.body.append(toggle.element);

    input(toggle).click();

    expect(listener).toHaveBeenCalledWith(true);
  });

  it("supports unsubscribing", () => {
    const toggle = new ToggleSwitch("t");
    const listener = vi.fn();
    const unsubscribe = toggle.onChange(listener);

    unsubscribe();
    toggle.setChecked(true);

    expect(listener).not.toHaveBeenCalled();
  });

  it("shows a focus ring while focused", () => {
    const toggle = new ToggleSwitch("t");
    document.body.append(toggle.element);

    input(toggle).dispatchEvent(new FocusEvent("focus"));
    expect(toggle.element.style.boxShadow).not.toBe("");

    input(toggle).dispatchEvent(new FocusEvent("blur"));
    expect(toggle.element.style.boxShadow).toBe("");
  });

  it("detaches and drops listeners on destroy", () => {
    const toggle = new ToggleSwitch("t");
    const listener = vi.fn();
    toggle.onChange(listener);
    document.body.append(toggle.element);

    toggle.destroy();
    toggle.setChecked(true);

    expect(toggle.element.isConnected).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("DragHandle", () => {
  const mouse = (type: string, clientX: number, clientY: number) =>
    new MouseEvent(type, { clientX, clientY, bubbles: true });

  function setup() {
    const target = document.createElement("div");
    const handle = new DragHandle(target);
    target.append(handle.element);
    document.body.append(target);

    vi.spyOn(handle.element, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 100, y: 100, width: 7, height: 30 }),
    );
    vi.spyOn(target, "clientWidth", "get").mockReturnValue(150);
    vi.spyOn(target, "clientHeight", "get").mockReturnValue(30);

    return { target, handle };
  }

  it("moves the target with the mouse, keeping the grab offset", () => {
    const { target, handle } = setup();

    handle.element.dispatchEvent(mouse("mousedown", 105, 110));
    document.dispatchEvent(mouse("mousemove", 305, 210));

    expect(target.style.left).toBe("300px");
    expect(target.style.top).toBe("200px");
    expect(target.style.right).toBe("auto");
    expect(target.style.bottom).toBe("auto");
    expect(handle.element.style.cursor).toBe("grabbing");
  });

  it("clamps the target inside the viewport", () => {
    const { target, handle } = setup();

    handle.element.dispatchEvent(mouse("mousedown", 100, 100));
    document.dispatchEvent(mouse("mousemove", -50, 99_999));

    expect(target.style.left).toBe("0px");
    expect(target.style.top).toBe(`${window.innerHeight - 30}px`);
  });

  it("stops following the mouse after release", () => {
    const { target, handle } = setup();

    handle.element.dispatchEvent(mouse("mousedown", 100, 100));
    document.dispatchEvent(mouse("mouseup", 100, 100));
    document.dispatchEvent(mouse("mousemove", 300, 300));

    expect(target.style.left).toBe("");
    expect(handle.element.style.cursor).toBe("grab");
  });
});

describe("StatusPane", () => {
  it("mounts handle, text and toggle into the parent", () => {
    const pane = new StatusPane().mount();

    expect(document.body.contains(pane.element)).toBe(true);
    expect([...pane.element.children]).toEqual([
      pane.dragHandle.element,
      pane.statusText.element,
      pane.toggle.element,
    ]);
  });

  it("removes itself on destroy", () => {
    const pane = new StatusPane().mount();

    pane.destroy();

    expect(pane.element.isConnected).toBe(false);
  });
});
