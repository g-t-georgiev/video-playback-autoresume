import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createApp, type App } from "./app";
import { bootstrap } from "./bootstrap";
import { HOST_ID } from "./components/StatusPane";
import { Timings } from "./config";
import { MemoryStore, type ChangeListener } from "./storage";
import { createPlayerDom } from "./test/fake-video";

const widget = <E extends Element>(selector: string) =>
  document.getElementById(HOST_ID)?.shadowRoot?.querySelector<E>(selector) ?? null;
const statusText = () => widget(".status-text")?.textContent;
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
    await store.set("position", { left: 40, top: 50 });
    app = await createApp({ store });

    expect(widget<HTMLElement>(".status-pane")?.style.left).toBe("40px");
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
