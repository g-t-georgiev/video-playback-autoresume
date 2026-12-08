import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Timings } from "../config";
import { createFakeVideo, createPlayerDom, showConfirmDialog } from "@vpa/youtube/testing";
import { AutoResumer } from "./AutoResumer";

/** Lets pending promise callbacks (e.g. after `await video.play()`) run. */
const flushPromises = () => vi.advanceTimersByTimeAsync(0);

describe("AutoResumer", () => {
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
    document.body.replaceChildren();
  });

  it("resumes after a pause the user didn't initiate", async () => {
    const { video } = createPlayerDom();
    await resumer.start();

    video.pause();
    expect(video.paused).toBe(true);

    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(video.play).toHaveBeenCalledTimes(1);
    expect(video.paused).toBe(false);
    expect(onResume).toHaveBeenCalledWith(expect.any(Date));
  });

  it("confirms the 'Continue watching?' dialog after resuming", async () => {
    const { video } = createPlayerDom();
    await resumer.start();

    const yes = showConfirmDialog();
    const click = vi.spyOn(yes, "click");
    video.pause();

    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(click).toHaveBeenCalledTimes(1);
    expect(yes.isConnected).toBe(false);
  });

  it("confirms the dialog in any language", async () => {
    const { video } = createPlayerDom();
    await resumer.start();

    const ja = showConfirmDialog({ label: "Ja" });
    const click = vi.spyOn(ja, "click");
    video.pause();

    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(click).toHaveBeenCalledTimes(1);
  });

  it("ignores a hidden dialog YouTube kept in the DOM", async () => {
    const { video } = createPlayerDom(createFakeVideo({ paused: true }));
    const stale = showConfirmDialog();
    (stale.closest("ytd-popup-container") as HTMLElement).style.display = "none";
    const click = vi.spyOn(stale, "click");

    const started = resumer.start();
    await vi.advanceTimersByTimeAsync(Timings.confirmButtonTimeoutMs);
    await started;

    expect(click).not.toHaveBeenCalled();
    expect(video.play).not.toHaveBeenCalled();
  });

  it("gives up waiting for the dialog after the timeout", async () => {
    const { video } = createPlayerDom();
    await resumer.start();

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs + Timings.confirmButtonTimeoutMs);
    const late = showConfirmDialog();
    const click = vi.spyOn(late, "click");
    await vi.advanceTimersByTimeAsync(0);

    expect(click).not.toHaveBeenCalled();
  });

  it.each([
    ["a pointer press", () => new PointerEvent("pointerdown", { bubbles: true })],
    ["a key press", () => new KeyboardEvent("keydown", { key: "Enter", bubbles: true })],
  ])("doesn't confirm a dialog the user opens with %s after resuming", async (_name, input) => {
    const { video } = createPlayerDom();
    await resumer.start();
    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    // E.g. "Unsubscribe?", which has the same structure as the prompt.
    document.body.dispatchEvent(input());
    const confirm = showConfirmDialog({ label: "Unsubscribe" });
    const click = vi.spyOn(confirm, "click");
    await vi.advanceTimersByTimeAsync(Timings.confirmButtonTimeoutMs);

    expect(click).not.toHaveBeenCalled();
    expect(confirm.isConnected).toBe(true);
  });

  it("confirms a prompt that renders late, with no input meanwhile", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    const yes = showConfirmDialog();
    await flushPromises();

    expect(yes.isConnected).toBe(false);
  });

  it("doesn't replay a video that reached its end", async () => {
    const { video } = createPlayerDom();
    await resumer.start();

    video.finish();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

    expect(video.play).not.toHaveBeenCalled();
    expect(onResume).not.toHaveBeenCalled();
  });

  it("still resumes a later pause once the ended video is played again", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    video.finish();
    await video.play();

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(video.play).toHaveBeenCalledTimes(2);
    expect(video.paused).toBe(false);
  });

  it("leaves thumbnail previews alone", async () => {
    createPlayerDom();
    await resumer.start();
    const preview = document.createElement("div");
    preview.id = "inline-preview-player";
    preview.className = "html5-video-player";
    const previewVideo = createFakeVideo();
    preview.append(previewVideo);
    document.body.append(preview);

    previewVideo.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

    expect(previewVideo.play).not.toHaveBeenCalled();
  });

  it.each([
    ["the play button", (dom: ReturnType<typeof createPlayerDom>) => dom.playButton],
    ["the player wrapper", (dom: ReturnType<typeof createPlayerDom>) => dom.wrapper],
    ["the video container", (dom: ReturnType<typeof createPlayerDom>) => dom.container],
  ])("does not resume when focus is on %s", async (_name, focusTarget) => {
    const dom = createPlayerDom();
    await resumer.start();

    focusTarget(dom).focus();
    dom.video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

    expect(dom.video.play).not.toHaveBeenCalled();
    expect(onResume).not.toHaveBeenCalled();
  });

  it("does not resume a pause right after a Space key press", async () => {
    const { video } = createPlayerDom();
    await resumer.start();

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " " }));
    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

    expect(video.play).not.toHaveBeenCalled();
  });

  it.each(["MediaPlayPause", "MediaPause"])(
    "does not resume a pause right after a %s media key press",
    async (key) => {
      const { video } = createPlayerDom();
      await resumer.start();

      // A media key in a focused window: Firefox sends it to the page too.
      window.dispatchEvent(new KeyboardEvent("keydown", { code: key, key }));
      video.pause();
      await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

      expect(video.play).not.toHaveBeenCalled();
    },
  );

  it("does not resume a pause right after a click inside the player", async () => {
    // Engines like WebKit don't move focus to the player on click.
    const { video } = createPlayerDom();
    await resumer.start();

    video.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

    expect(video.play).not.toHaveBeenCalled();
  });

  it("does not take its own click on the dialog for the user's", async () => {
    // The dialog may sit inside the player (it does in the demo), and the next
    // prompt can follow right after the resumer confirmed the last one.
    const { wrapper, video } = createPlayerDom();
    await resumer.start();

    showConfirmDialog({ parent: wrapper });
    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);
    expect(video.play).toHaveBeenCalledTimes(1);

    showConfirmDialog({ parent: wrapper });
    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(video.play).toHaveBeenCalledTimes(2);
  });

  it("still resumes after a click outside the player", async () => {
    const { video } = createPlayerDom();
    const elsewhere = document.createElement("button");
    document.body.append(elsewhere);
    await resumer.start();

    elsewhere.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(video.play).toHaveBeenCalledTimes(1);
  });

  it("does not let an old Space key press suppress a later auto-resume", async () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(1_000);
    const { video } = createPlayerDom();
    await resumer.start();

    // Space pressed somewhere that doesn't pause the video (e.g. scrolling).
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " " }));
    now.mockReturnValue(1_000 + Timings.userInputWindowMs + 1);

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(video.play).toHaveBeenCalledTimes(1);
  });

  it("cancels a pending resume when stopped", async () => {
    const { video } = createPlayerDom();
    await resumer.start();

    video.pause();
    resumer.stop();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

    expect(video.play).not.toHaveBeenCalled();
    expect(resumer.running).toBe(false);
  });

  it("does not confirm a dialog that appears after being stopped", async () => {
    const { video } = createPlayerDom();
    await resumer.start();

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs); // resumed, now polling for the dialog
    resumer.stop();
    const yes = showConfirmDialog();
    const click = vi.spyOn(yes, "click");
    await vi.advanceTimersByTimeAsync(Timings.confirmButtonTimeoutMs);

    expect(click).not.toHaveBeenCalled();
  });

  it("ignores pauses once stopped", async () => {
    const { video } = createPlayerDom();
    await resumer.start();
    resumer.stop();

    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs * 2);

    expect(video.play).not.toHaveBeenCalled();
  });

  it("follows the video element when the page replaces it", async () => {
    const { container, video: oldVideo } = createPlayerDom();
    await resumer.start();

    const newVideo = createFakeVideo();
    oldVideo.replaceWith(newVideo);
    await flushPromises();
    expect(container.contains(newVideo)).toBe(true);

    newVideo.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(newVideo.play).toHaveBeenCalledTimes(1);
  });

  it("resumes the new element when the page replaces the video before resuming", async () => {
    const { video: oldVideo } = createPlayerDom();
    await resumer.start();

    oldVideo.pause();
    const newVideo = createFakeVideo({ paused: true });
    oldVideo.replaceWith(newVideo);
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(oldVideo.play).not.toHaveBeenCalled();
    expect(newVideo.play).toHaveBeenCalledTimes(1);
    expect(newVideo.paused).toBe(false);
  });

  it("confirms a dialog that is already open when started", async () => {
    const { video } = createPlayerDom(createFakeVideo({ paused: true }));
    const yes = showConfirmDialog();

    await resumer.start();

    expect(yes.isConnected).toBe(false);
    expect(video.play).toHaveBeenCalledTimes(1);
  });

  it("attaches listeners before waiting on the initial dialog lookup", async () => {
    const { video } = createPlayerDom(createFakeVideo({ paused: true }));
    const started = resumer.start();

    await video.play();
    video.pause();
    await vi.advanceTimersByTimeAsync(Timings.resumeDelayMs);

    expect(video.play).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(Timings.confirmButtonTimeoutMs);
    await started;
  });
});
