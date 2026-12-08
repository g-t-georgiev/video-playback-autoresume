import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { DragHandle, placeInViewport } from "./DragHandle";
import { PlayerButton } from "./PlayerButton";
import { SettingsMenu } from "./SettingsMenu";
import { HOST_ID, StatusPane } from "./StatusPane";
import { StatusText } from "./StatusText";
import { Toast } from "./Toast";
import { ToggleSwitch } from "./ToggleSwitch";

afterEach(() => {
  document.body.replaceChildren();
});

const pointer = (type: string, clientX: number, clientY: number) =>
  new PointerEvent(type, { clientX, clientY, button: 0, bubbles: true });

describe("StatusText", () => {
  const text = (status: StatusText) => status.element.querySelector(".status-text")?.textContent;

  it("shows a placeholder, the last resume time, and resets", () => {
    const status = new StatusText("Title");

    expect(status.element.querySelector(".status-title")?.textContent).toBe("Title");
    expect(text(status)).toBe("Last: --:--");

    status.setLastResumed(new Date(2026, 0, 1, 9, 3));
    expect(text(status)).toBe("Last: 09:03");

    status.setLastResumed(null);
    expect(text(status)).toBe("Last: --:--");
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
  function setup(options = {}) {
    const target = document.createElement("div");
    const grip = document.createElement("span");
    target.append(grip);
    document.body.append(target);
    const handle = new DragHandle(grip, target, options);

    vi.spyOn(target, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 100, y: 100, width: 150, height: 40 }),
    );

    return { target, grip, handle };
  }

  /** A classic 15 px scrollbar: `position: fixed` lays out inside it, unlike `innerWidth`. */
  function withScrollbar() {
    const width = window.innerWidth - 15;
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(width);
    vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(window.innerHeight);
    return width;
  }

  it("moves the target with the pointer, keeping the grab offset", () => {
    const { target, grip } = setup();

    grip.dispatchEvent(pointer("pointerdown", 105, 110));
    document.dispatchEvent(pointer("pointermove", 305, 210));

    expect(target.style.left).toBe("300px");
    expect(target.style.top).toBe("200px");
    expect(target.style.right).toBe("auto");
    expect(target.style.bottom).toBe("auto");
    expect(target.classList.contains("is-dragging")).toBe(true);
  });

  it("follows the pointer from the first pixel", () => {
    const { target, grip } = setup();

    grip.dispatchEvent(pointer("pointerdown", 105, 110));
    document.dispatchEvent(pointer("pointermove", 106, 111));

    expect(target.style.left).toBe("101px");
    expect(target.style.top).toBe("101px");
    // Still within the click threshold, so not (yet) a drag.
    expect(target.classList.contains("is-dragging")).toBe(false);
  });

  it("clamps the target inside the viewport, scrollbar excluded", () => {
    const width = withScrollbar();
    const { target, grip } = setup();

    grip.dispatchEvent(pointer("pointerdown", 100, 100));
    document.dispatchEvent(pointer("pointermove", 99_999, 100));

    expect(target.style.left).toBe(`${width - 150}px`);
  });

  it("doesn't move when a drag ends nearer the right edge", () => {
    const width = withScrollbar();
    const onDragEnd = vi.fn();
    const { target, grip } = setup({ onDragEnd });

    grip.dispatchEvent(pointer("pointerdown", 100, 100));
    document.dispatchEvent(pointer("pointermove", 800, 100));
    const left = parseFloat(target.style.left);
    document.dispatchEvent(pointer("pointerup", 800, 100));

    // Re-expressed from the right edge, the pane's box is exactly where it was.
    expect(onDragEnd).toHaveBeenCalledWith({ anchor: "right", x: width - left - 150, y: 100 });
    expect(target.style.right).toBe(`${width - left - 150}px`);
  });

  it("clamps the target inside the viewport", () => {
    const { target, grip } = setup();

    grip.dispatchEvent(pointer("pointerdown", 100, 100));
    document.dispatchEvent(pointer("pointermove", -50, 99_999));

    expect(target.style.left).toBe("0px");
    expect(target.style.top).toBe(`${window.innerHeight - 40}px`);
  });

  it("reports the final position, anchored to the nearer edge", () => {
    const onDragEnd = vi.fn();
    const { target, grip } = setup({ onDragEnd });

    grip.dispatchEvent(pointer("pointerdown", 100, 100));
    document.dispatchEvent(pointer("pointermove", 200, 150));
    document.dispatchEvent(pointer("pointerup", 200, 150));
    document.dispatchEvent(pointer("pointermove", 300, 300));

    expect(target.style.left).toBe("200px");
    expect(target.classList.contains("is-dragging")).toBe(false);
    expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({ anchor: "left", x: 200, y: 150 });

    grip.dispatchEvent(pointer("pointerdown", 200, 150));
    document.dispatchEvent(pointer("pointermove", window.innerWidth - 100, 150));
    document.dispatchEvent(pointer("pointerup", window.innerWidth - 100, 150));

    expect(onDragEnd).toHaveBeenLastCalledWith({ anchor: "right", x: 50, y: 100 });
    expect(target.style.right).toBe("50px");
    expect(target.style.left).toBe("auto");
  });

  it("treats a press without movement as a click, not a drag", () => {
    const onDragEnd = vi.fn();
    const { grip } = setup({ onDragEnd });
    const click = vi.fn();
    grip.addEventListener("click", click);

    grip.dispatchEvent(pointer("pointerdown", 100, 100));
    document.dispatchEvent(pointer("pointermove", 101, 101));
    document.dispatchEvent(pointer("pointerup", 101, 101));
    grip.click();

    expect(onDragEnd).not.toHaveBeenCalled();
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("swallows the click that ends a drag", () => {
    const { grip } = setup();
    const click = vi.fn();
    grip.addEventListener("click", click);

    grip.dispatchEvent(pointer("pointerdown", 100, 100));
    document.dispatchEvent(pointer("pointermove", 200, 200));
    document.dispatchEvent(pointer("pointerup", 200, 200));
    grip.click();

    expect(click).not.toHaveBeenCalled();
  });
});

describe("placeInViewport", () => {
  it("pulls an element back into a smaller viewport", () => {
    const target = document.createElement("div");
    vi.spyOn(target, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ width: 100, height: 40 }),
    );

    const placed = placeInViewport(target, { anchor: "right", x: 99_999, y: -10 });

    expect(placed).toEqual({ anchor: "right", x: window.innerWidth - 100, y: 0 });
    expect(target.style.right).toBe(`${window.innerWidth - 100}px`);
  });
});

describe("SettingsMenu", () => {
  function setup() {
    const menu = new SettingsMenu([
      { key: "notify", label: "Notify" },
      { key: "playerButton", label: "Button" },
    ]);
    document.body.append(menu.element);
    const input = (name: string) =>
      menu.element.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
    return { menu, input };
  }

  it("opens and closes from its button", () => {
    const { menu } = setup();

    menu.button.click();
    expect(menu.open).toBe(true);
    expect(menu.button.getAttribute("aria-expanded")).toBe("true");

    menu.button.click();
    expect(menu.open).toBe(false);
  });

  it("closes on Escape and on a press outside", () => {
    const { menu } = setup();

    menu.setOpen(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(menu.open).toBe(false);

    menu.setOpen(true);
    document.body.dispatchEvent(pointer("pointerdown", 0, 0));
    expect(menu.open).toBe(false);
  });

  it("reports the user's changes, but not values set from outside", () => {
    const { menu, input } = setup();
    const listener = vi.fn();
    menu.onChange(listener);

    menu.set("notify", true);
    expect(input("notify").checked).toBe(true);
    expect(listener).not.toHaveBeenCalled();

    input("playerButton").click();
    expect(listener).toHaveBeenCalledWith("playerButton", true);
  });
});

describe("StatusPane", () => {
  const query = <E extends Element>(pane: StatusPane, selector: string) =>
    pane.root.querySelector<E>(selector)!;

  it("mounts a shadow host holding grip, icon, text, switch and menu", () => {
    const pane = new StatusPane().mount();

    expect(document.getElementById(HOST_ID)).toBe(pane.element);
    expect(pane.root.querySelector("style")).not.toBeNull();
    expect([...pane.pane.children]).toEqual([
      query(pane, ".status-drag"),
      pane.iconButton,
      pane.statusText.element,
      pane.toggle.element,
      pane.menu.element,
    ]);
    expect(document.querySelector(".status-switch")).toBeNull();
  });

  it("dims when disabled", () => {
    const pane = new StatusPane().mount();

    pane.set("enabled", false);
    expect(pane.pane.classList.contains("is-off")).toBe(true);
    expect(pane.toggle.checked).toBe(false);

    pane.set("enabled", true);
    expect(pane.pane.classList.contains("is-off")).toBe(false);
  });

  it("collapses and expands from the icon button", () => {
    const pane = new StatusPane().mount();
    const listener = vi.fn();
    pane.onChange(listener);

    pane.iconButton.click();
    expect(pane.pane.classList.contains("is-collapsed")).toBe(true);
    expect(pane.iconButton.getAttribute("aria-expanded")).toBe("false");
    expect(listener).toHaveBeenLastCalledWith("collapsed", true);

    pane.iconButton.click();
    expect(pane.pane.classList.contains("is-collapsed")).toBe(false);
    expect(listener).toHaveBeenLastCalledWith("collapsed", false);
  });

  it("reports switch and menu changes", () => {
    const pane = new StatusPane().mount();
    const listener = vi.fn();
    pane.onChange(listener);

    query<HTMLInputElement>(pane, ".status-switch input").click();
    query<HTMLInputElement>(pane, 'input[name="notify"]').click();

    expect(listener).toHaveBeenCalledWith("enabled", true);
    expect(listener).toHaveBeenCalledWith("notify", true);
  });

  it("restores a saved position", () => {
    const pane = new StatusPane({ position: { anchor: "left", x: 12, y: 34 } }).mount();

    expect(pane.pane.style.left).toBe("12px");
    expect(pane.pane.style.top).toBe("34px");
  });

  it("removes itself on destroy", () => {
    const pane = new StatusPane().mount();

    pane.destroy();

    expect(pane.element.isConnected).toBe(false);
  });
});

describe("Toast", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const part = (toast: Toast, selector: string) =>
    toast.element.shadowRoot!.querySelector<HTMLElement>(selector)!;

  it("shows its content and hides itself after the duration", async () => {
    const toast = new Toast(1_000);

    toast.show({ title: "Resumed", detail: "14:07" });

    expect(toast.element.isConnected).toBe(true);
    expect(part(toast, ".toast-title").textContent).toBe("Resumed");
    expect(part(toast, ".toast-detail").textContent).toBe("14:07");
    expect(part(toast, ".toast-action").hidden).toBe(true);
    expect(toast.visible).toBe(true);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(toast.visible).toBe(false);
  });

  it("stays while hovered", async () => {
    const toast = new Toast(1_000);
    toast.show({ title: "t" });

    part(toast, ".toast").dispatchEvent(new PointerEvent("pointerenter"));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(toast.visible).toBe(true);

    part(toast, ".toast").dispatchEvent(new PointerEvent("pointerleave"));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(toast.visible).toBe(false);
  });

  it("runs its action and closes", () => {
    const toast = new Toast();
    const onClick = vi.fn();
    toast.show({ title: "t", action: { label: "Undo", onClick } });

    part(toast, ".toast-action").click();

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(toast.visible).toBe(false);
  });

  it("can be dismissed", () => {
    const toast = new Toast();
    toast.show({ title: "t" });

    part(toast, ".toast-close").click();

    expect(toast.visible).toBe(false);
  });
});

describe("PlayerButton", () => {
  function playerDom() {
    const player = document.createElement("div");
    player.className = "html5-video-player";
    const controls = document.createElement("div");
    controls.className = "ytp-right-controls";
    controls.append(document.createElement("button"));
    player.append(controls);
    document.body.append(player);
    return { player, controls };
  }

  it("attaches to the player's right controls when enabled", () => {
    const { controls } = playerDom();
    const button = new PlayerButton(() => {});

    button.enable();
    expect(controls.firstElementChild).toBe(button.element);

    button.disable();
    expect(button.element.isConnected).toBe(false);
  });

  it("re-attaches when the player is rebuilt", () => {
    const { player } = playerDom();
    const button = new PlayerButton(() => {});
    button.enable();

    player.remove();
    const { controls } = playerDom();
    document.dispatchEvent(new Event("yt-navigate-finish"));

    expect(controls.contains(button.element)).toBe(true);
    button.destroy();
  });

  it("toggles without the click reaching the player", () => {
    const { player } = playerDom();
    const onClick = vi.fn();
    const playerClick = vi.fn();
    player.addEventListener("click", playerClick);
    const button = new PlayerButton(onClick);
    button.enable();

    button.button.click();

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(playerClick).not.toHaveBeenCalled();
    button.destroy();
  });

  it("reflects the on/off state", () => {
    const button = new PlayerButton(() => {});

    button.setEnabled(false);
    expect(button.button.getAttribute("aria-pressed")).toBe("false");
    expect(button.button.title).toBe("Autoresume is off");

    button.setEnabled(true);
    button.setLastResumed(new Date(2026, 0, 1, 9, 3));
    expect(button.button.title).toBe("Autoresume is on (last 09:03)");
  });
});
