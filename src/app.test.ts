import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createApp, type App } from "./app";
import { bootstrap } from "./bootstrap";
import { Timings } from "./config";
import { createPlayerDom } from "./test/fake-video";

const statusText = () => document.querySelector(".status-text")?.textContent;
const checkbox = () => document.querySelector<HTMLInputElement>(".status-switch input")!;

describe("createApp", () => {
  let app: App;

  beforeEach(() => vi.useFakeTimers());

  afterEach(() => {
    app?.destroy();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("mounts the pane enabled and records auto-resumes", async () => {
    vi.setSystemTime(new Date(2026, 0, 1, 14, 7));
    const { video } = createPlayerDom();
    app = createApp();

    expect(checkbox().checked).toBe(true);
    expect(statusText()).toBe("Last: --:--");

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(video.paused).toBe(false);
    expect(statusText()).toBe("Last: 14:07");
  });

  it("stops resuming and resets the status when toggled off", async () => {
    const { video } = createPlayerDom();
    app = createApp();

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);
    checkbox().click();

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

    expect(checkbox().checked).toBe(false);
    expect(video.paused).toBe(true);
    expect(statusText()).toBe("Last: --:--");
  });

  it("removes the pane on destroy", () => {
    createPlayerDom();
    app = createApp();

    app.destroy();

    expect(document.querySelector(".status-switch")).toBeNull();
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
    expect(document.querySelector(".status-switch")).toBeNull();
  });

  it("mounts the app on YouTube once the page has loaded", async () => {
    vi.stubGlobal("location", { hostname: "www.youtube.com" });
    vi.spyOn(document, "readyState", "get").mockReturnValue("complete");

    const app = await bootstrap();

    expect(app).toBeDefined();
    expect(document.querySelector(".status-switch")).not.toBeNull();
    app?.destroy();
  });
});
