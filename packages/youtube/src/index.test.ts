import { afterEach, describe, expect, it } from "vite-plus/test";
import { isPlayerVideo, isPromptOpen, isYouTubeHost } from "./index";
import { createFakeVideo, createPlayerDom, showConfirmDialog } from "./testing";

afterEach(() => {
  document.body.replaceChildren();
});

describe("isPlayerVideo", () => {
  it("accepts the video inside a player", () => {
    const { video } = createPlayerDom();
    expect(isPlayerVideo(video)).toBe(true);
  });

  it("rejects thumbnail previews, stray videos and other targets", () => {
    const preview = document.createElement("div");
    preview.id = "inline-preview-player";
    preview.className = "html5-video-player";
    const previewVideo = createFakeVideo();
    preview.append(previewVideo);
    document.body.append(preview);

    expect(isPlayerVideo(previewVideo)).toBe(false);
    expect(isPlayerVideo(document.createElement("video"))).toBe(false);
    expect(isPlayerVideo(document.body)).toBe(false);
    expect(isPlayerVideo(null)).toBe(false);
  });
});

describe("isPromptOpen", () => {
  function setVisibility(value: DocumentVisibilityState): void {
    Object.defineProperty(document, "visibilityState", { value, configurable: true });
  }

  afterEach(() => {
    delete (document as { visibilityState?: unknown }).visibilityState;
  });

  it("accepts an open, rendered prompt", () => {
    expect(isPromptOpen(showConfirmDialog())).toBe(true);
  });

  it("rejects a closed prompt kept in the DOM, shown or hidden page", () => {
    const button = showConfirmDialog({ state: "closed" });

    expect(isPromptOpen(button)).toBe(false);
    setVisibility("hidden");
    expect(isPromptOpen(button)).toBe(false);
  });

  it("accepts an open prompt a hidden page hasn't rendered", () => {
    const button = showConfirmDialog({ state: "opening" });
    setVisibility("hidden");

    expect(isPromptOpen(button)).toBe(true);
  });

  it("waits for a shown page to render it", () => {
    expect(isPromptOpen(showConfirmDialog({ state: "opening" }))).toBe(false);
  });

  it("without the dialog around it, goes by the button's visibility", () => {
    const button = document.createElement("button");
    document.body.append(button);
    setVisibility("hidden");
    expect(isPromptOpen(button)).toBe(true);

    button.style.display = "none";
    expect(isPromptOpen(button)).toBe(false);
  });
});

describe("isYouTubeHost", () => {
  it.each(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"])(
    "accepts %s",
    (host) => expect(isYouTubeHost(host)).toBe(true),
  );

  it.each(["notyoutube.com", "youtube.com.evil.test", "localhost", "youtu.be"])(
    "rejects %s",
    (host) => expect(isYouTubeHost(host)).toBe(false),
  );
});

describe("showConfirmDialog", () => {
  it("builds a dialog the confirm selector finds, removed on click", async () => {
    const { Selectors } = await import("./selectors");
    const yes = showConfirmDialog({ label: "Ja" });

    expect(document.querySelector(Selectors.ConfirmButton)).toBe(yes);
    yes.click();
    expect(yes.isConnected).toBe(false);
  });
});
