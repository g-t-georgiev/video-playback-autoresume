import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createApp, type App } from "./app";
import { bootstrap } from "./bootstrap";
import { HOST_ID } from "./components/StatusPane";
import { Timings } from "./config";
import { MemoryStore, type ChangeListener } from "./storage";
import { ExtensionToolbar, type ToolbarState } from "./toolbar";
import { createPlayerDom } from "@vpa/youtube/testing";

const widget = <E extends Element>(selector: string) =>
  document.getElementById(HOST_ID)?.shadowRoot?.querySelector<E>(selector) ?? null;
const statusText = () => widget(".status-text")?.textContent;
const toast = () => document.getElementById("video-autoresume-toast")?.shadowRoot;
const toastVisible = () => toast()?.querySelector<HTMLElement>(".toast")?.hidden === false;
const checkbox = () => widget<HTMLInputElement>(".status-switch input")!;

/** Memory store whose subscribers can be fed changes "from another tab". */
class SharedStore extends MemoryStore {
  readonly listeners = new Set<ChangeListener>();

  override subscribe(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async changeElsewhere(key: string, value: unknown): Promise<void> {
    await this.set(key, value);
    for (const listener of this.listeners) listener(key, value);
  }
}

describe("createApp", () => {
  let app: App | undefined;

  beforeEach(() => vi.useFakeTimers());

  afterEach(() => {
    app?.destroy();
    app = undefined;
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("mounts the pane enabled by default and records auto-resumes", async () => {
    vi.setSystemTime(new Date(2026, 0, 1, 14, 7));
    const { video } = createPlayerDom();
    app = await createApp({ store: new MemoryStore() });

    expect(checkbox().checked).toBe(true);
    expect(statusText()).toBe("Last: --:--");

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(video.paused).toBe(false);
    expect(statusText()).toBe("Last: 14:07");
  });

  it("stops resuming, resets the status and saves the choice when toggled off", async () => {
    const { video } = createPlayerDom();
    const store = new MemoryStore();
    app = await createApp({ store });

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);
    checkbox().click();

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

    expect(checkbox().checked).toBe(false);
    expect(video.paused).toBe(true);
    expect(statusText()).toBe("Last: --:--");
    await expect(store.get("enabled")).resolves.toBe(false);
  });

  it("starts disabled when it was switched off before", async () => {
    const { video } = createPlayerDom();
    const store = new MemoryStore();
    await store.set("enabled", false);
    app = await createApp({ store });

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

    expect(checkbox().checked).toBe(false);
    expect(video.paused).toBe(true);
  });

  it("ignores a malformed saved value", async () => {
    createPlayerDom();
    const store = new MemoryStore();
    await store.set("enabled", "nope");
    app = await createApp({ store });

    expect(checkbox().checked).toBe(true);
  });

  it("follows the toggle when it changes in another tab, without writing it back", async () => {
    const { video } = createPlayerDom();
    const store = new SharedStore();
    app = await createApp({ store });
    const set = vi.spyOn(store, "set");

    await store.changeElsewhere("enabled", false);
    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

    expect(checkbox().checked).toBe(false);
    expect(video.paused).toBe(true);
    expect(set).toHaveBeenCalledTimes(1); // only `changeElsewhere`'s own write

    await store.changeElsewhere("enabled", true);
    await video.play();
    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(checkbox().checked).toBe(true);
    expect(video.paused).toBe(false);
  });

  it("restores the saved position", async () => {
    createPlayerDom();
    const store = new MemoryStore();
    await store.set("position", { anchor: "left", x: 40, y: 50 });
    app = await createApp({ store });

    expect(widget<HTMLElement>(".status-pane")?.style.left).toBe("40px");
  });

  it("notifies on each resume, and turns off from the notification", async () => {
    vi.setSystemTime(new Date(2026, 0, 1, 14, 7));
    const { video } = createPlayerDom();
    const store = new MemoryStore();
    app = await createApp({ store });

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);
    expect(toastVisible()).toBe(true);
    expect(toast()?.querySelector(".toast-detail")?.textContent).toBe(
      "14:07 · first time this session",
    );

    await video.play();
    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);
    expect(toast()?.querySelector(".toast-detail")?.textContent).toBe(
      "14:07 · 2 times this session",
    );

    toast()?.querySelector<HTMLElement>(".toast-action")?.click();
    expect(checkbox().checked).toBe(false);
    await expect(store.get("enabled")).resolves.toBe(false);
  });

  it("doesn't notify when notifications are off", async () => {
    const { video } = createPlayerDom();
    const store = new MemoryStore();
    await store.set("notify", false);
    app = await createApp({ store });

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(video.paused).toBe(false);
    expect(toastVisible()).toBe(false);
  });

  it("restores the collapsed state and saves changes to it", async () => {
    createPlayerDom();
    const store = new MemoryStore();
    await store.set("collapsed", true);
    app = await createApp({ store });

    expect(widget(".status-pane")?.classList.contains("is-collapsed")).toBe(true);

    widget<HTMLButtonElement>(".status-icon-button")?.click();

    expect(widget(".status-pane")?.classList.contains("is-collapsed")).toBe(false);
    await expect(store.get("collapsed")).resolves.toBe(false);
  });

  it("toggles auto-resume from the player button", async () => {
    const { wrapper } = createPlayerDom();
    const controls = document.createElement("div");
    controls.className = "ytp-right-controls";
    wrapper.append(controls);
    const store = new MemoryStore();
    app = await createApp({ store });

    const host = controls.querySelector("#video-autoresume-player-button");
    expect(host).not.toBeNull();

    host?.shadowRoot?.querySelector("button")?.click();

    expect(checkbox().checked).toBe(false);
    await expect(store.get("enabled")).resolves.toBe(false);
  });

  it("removes the player button when switched off in the menu", async () => {
    const { wrapper } = createPlayerDom();
    const controls = document.createElement("div");
    controls.className = "ytp-right-controls";
    wrapper.append(controls);
    app = await createApp({ store: new MemoryStore() });

    widget<HTMLInputElement>('input[name="playerButton"]')?.click();

    expect(document.getElementById("video-autoresume-player-button")).toBeNull();
  });

  it("reports the tab's resume count and on/off state to the toolbar", async () => {
    const { video } = createPlayerDom();
    const store = new SharedStore();
    const reports: ToolbarState[] = [];
    app = await createApp({ store, toolbar: { report: (state) => reports.push(state) } });

    expect(reports).toEqual([{ resumes: 0, enabled: true }]);

    for (const _ of [1, 2]) {
      video.pause();
      await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);
    }
    expect(reports.slice(1)).toEqual([
      { resumes: 1, enabled: true },
      { resumes: 2, enabled: true },
    ]);

    // Turned off in another tab, or with the toolbar button: the count starts over.
    await store.changeElsewhere("enabled", false);
    await store.changeElsewhere("enabled", true);
    expect(reports.slice(3)).toEqual([
      { resumes: 0, enabled: false },
      { resumes: 0, enabled: true },
    ]);
  });

  it("has no toolbar outside the extension", async () => {
    createPlayerDom();
    app = await createApp({ store: new MemoryStore() });

    expect(ExtensionToolbar.probe()).toBeNull();
  });

  it("removes the pane on destroy", async () => {
    createPlayerDom();
    app = await createApp({ store: new MemoryStore() });

    app.destroy();
    app = undefined;

    expect(document.getElementById(HOST_ID)).toBeNull();
  });
});

describe("bootstrap", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it("does nothing inside a frame, e.g. an embedded player", async () => {
    vi.stubGlobal("location", { hostname: "www.youtube.com" });
    vi.spyOn(window, "top", "get").mockReturnValue({} as Window);

    await expect(bootstrap()).resolves.toBeUndefined();
    expect(document.getElementById(HOST_ID)).toBeNull();
  });

  it("does nothing on unsupported hosts", async () => {
    vi.stubGlobal("location", { hostname: "example.com" });

    await expect(bootstrap()).resolves.toBeUndefined();
    expect(document.getElementById(HOST_ID)).toBeNull();
  });

  it("mounts the app on YouTube once the page has loaded", async () => {
    vi.stubGlobal("location", { hostname: "www.youtube.com" });
    vi.spyOn(document, "readyState", "get").mockReturnValue("complete");

    const app = await bootstrap();

    expect(app).toBeDefined();
    expect(widget(".status-switch")).not.toBeNull();
    app?.destroy();
  });
});
