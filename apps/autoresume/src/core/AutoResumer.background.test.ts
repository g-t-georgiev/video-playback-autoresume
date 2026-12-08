import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Timings } from "../config";
import { createPlayerDom, showConfirmDialog } from "@vpa/youtube/testing";
import { AutoResumer } from "./AutoResumer";

type PageState = "active" | "hidden" | "unfocused";

/** Emulates the tab being shown, in the background or minimized, or its window losing focus. */
function setPageState(state: PageState, { notify = true } = {}): void {
  const visibility = state === "hidden" ? "hidden" : "visible";
  Object.defineProperty(document, "visibilityState", { value: visibility, configurable: true });
  Object.defineProperty(document, "hidden", { value: state === "hidden", configurable: true });
  vi.spyOn(document, "hasFocus").mockReturnValue(state === "active");

  if (!notify) return;
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event(state === "active" ? "focus" : "blur"));
}

describe.each<PageState>(["hidden", "unfocused"])("AutoResumer while the page is %s", (state) => {
  let resumer: AutoResumer;
  let onResume: ReturnType<typeof vi.fn<(at: Date) => void>>;

  beforeEach(() => {
    vi.useFakeTimers();
    onResume = vi.fn();
    resumer = new AutoResumer({ onResume });
  });

  afterEach(() => {
    resumer.stop();
    vi.useRealTimers();
    // Back to happy-dom's own visible, focused document.
    delete (document as { visibilityState?: unknown }).visibilityState;
    delete (document as { hidden?: unknown }).hidden;
    document.body.replaceChildren();
  });

  it("confirms the prompt and resumes", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    setPageState(state);

    video.pause();
    const yes = showConfirmDialog();
    const click = vi.spyOn(yes, "click");
    await vi.advanceTimersByTimeAsync(0);

    expect(click).toHaveBeenCalledTimes(1);
    expect(video.paused).toBe(false);
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  // Minimized or in a background tab: no animation frames, so YouTube's dialog
  // opens but doesn't render.
  it.runIf(state === "hidden")("confirms a prompt that opened but isn't rendered", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    setPageState(state);

    video.pause();
    const yes = showConfirmDialog({ state: "opening" });
    const click = vi.spyOn(yes, "click");
    await vi.advanceTimersByTimeAsync(0);

    expect(click).toHaveBeenCalledTimes(1);
    expect(video.paused).toBe(false);
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it("ignores a closed prompt kept in the DOM", async () => {
    const { video } = createPlayerDom();
    const stale = showConfirmDialog({ state: "closed" });
    const click = vi.spyOn(stale, "click");
    await resumer.start();
    setPageState(state);

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 10);

    expect(click).not.toHaveBeenCalled();
    expect(video.play).not.toHaveBeenCalled();
  });

  it("waits for a prompt that renders late", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    setPageState(state);

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.confirmButtonTimeoutMs * 10);
    showConfirmDialog();
    await vi.advanceTimersByTimeAsync(0);

    expect(video.paused).toBe(false);
  });

  it("resumes even with stale focus left on the player", async () => {
    const { playButton, video } = createPlayerDom();
    await resumer.start();
    playButton.focus();
    setPageState(state);

    video.pause();
    showConfirmDialog();
    await vi.advanceTimersByTimeAsync(0);

    expect(video.paused).toBe(false);
  });

  it("leaves a pause without a prompt alone, e.g. a media key", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    setPageState(state);

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 10);

    expect(video.play).not.toHaveBeenCalled();
    expect(onResume).not.toHaveBeenCalled();
  });

  it("leaves a video that reached its end alone, even once the page is back", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    setPageState(state);

    video.finish();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 10);
    setPageState("active");
    await vi.advanceTimersByTimeAsync(Timings.confirmButtonTimeoutMs * 2);

    expect(video.play).not.toHaveBeenCalled();
    expect(onResume).not.toHaveBeenCalled();
  });

  it("still leaves it alone once the page is back", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    setPageState(state);
    video.pause();

    setPageState("active");
    await vi.advanceTimersByTimeAsync(Timings.confirmButtonTimeoutMs);

    expect(video.play).not.toHaveBeenCalled();
  });

  it("confirms a prompt that only renders once the page is back", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    setPageState(state);
    video.pause();

    // Disconnects the background wait, as a hidden tab would just not render it.
    setPageState("active");
    const yes = showConfirmDialog();
    const click = vi.spyOn(yes, "click");
    // Both `visibilitychange` and `focus` fire: only one resume is expected.
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(0);

    expect(click).toHaveBeenCalledTimes(1);
    expect(video.play).toHaveBeenCalledTimes(1);
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it("retries a play the browser refused in the background once the page is back", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    setPageState(state);
    const play = video.play.getMockImplementation()!;
    video.play.mockRejectedValueOnce(new DOMException("Not allowed", "NotAllowedError"));
    vi.spyOn(console, "warn").mockImplementation(() => {});

    video.pause();
    const yes = showConfirmDialog();
    const click = vi.spyOn(yes, "click");
    await vi.advanceTimersByTimeAsync(0);
    expect(video.paused).toBe(true);
    expect(onResume).not.toHaveBeenCalled();

    video.play.mockImplementation(play);
    setPageState("active");
    await vi.advanceTimersByTimeAsync(0);

    expect(click).toHaveBeenCalledTimes(1);
    expect(video.paused).toBe(false);
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it("stops waiting for the prompt once the user plays", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    setPageState(state);
    video.pause();

    await video.play();
    video.play.mockClear();
    const yes = showConfirmDialog();
    const click = vi.spyOn(yes, "click");
    await vi.advanceTimersByTimeAsync(0);

    expect(click).not.toHaveBeenCalled();
  });

  it("stops waiting for the prompt when stopped", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    setPageState(state);
    video.pause();

    resumer.stop();
    const yes = showConfirmDialog();
    const click = vi.spyOn(yes, "click");
    setPageState("active");
    await vi.advanceTimersByTimeAsync(Timings.confirmButtonTimeoutMs);

    expect(click).not.toHaveBeenCalled();
    expect(video.play).not.toHaveBeenCalled();
  });

  it("goes back to the foreground rules once the page is back", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    setPageState(state);
    setPageState("active");

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(video.play).toHaveBeenCalledTimes(1);
  });
});
